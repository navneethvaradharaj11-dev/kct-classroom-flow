-- ============================================================================
-- Phase 3I-X3: Real Database Permissions & Security Isolation Verification
-- Target Database: disposable_test_baseline
-- ============================================================================

DO $$
DECLARE
    v_faculty_id TEXT := 'faculty-test-uid-1001';
    v_other_faculty_id TEXT := 'faculty-test-uid-1002';
    v_admin_id TEXT := 'admin-test-uid-9999';
    v_student_id TEXT := 'student-test-uid-5001';

    v_session_a_id UUID;
    v_session_b_id UUID;
    v_q_a1_id UUID;
    v_q_a2_id UUID;
    v_q_b1_id UUID;

    v_join_alice JSONB;
    v_p_alice_id UUID;
    v_p_alice_token TEXT;

    v_join_bob JSONB;
    v_p_bob_id UUID;
    v_p_bob_token TEXT;

    v_res JSONB;
    v_count INT;
    v_error_caught BOOLEAN;
    v_correct_answer TEXT;
    v_clamped_lat INT;
    v_clamped_down FLOAT;
BEGIN
    RAISE NOTICE '--- [1/11] Setting up test fixtures ---';

    -- Create faculty profiles and roles
    INSERT INTO public.profiles (id, email, full_name)
    VALUES (v_faculty_id, 'prof1@kct.ac.in', 'Professor Alpha'),
           (v_other_faculty_id, 'prof2@kct.ac.in', 'Professor Beta'),
           (v_admin_id, 'admin@kct.ac.in', 'Platform Administrator')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_faculty_id, 'faculty'),
           (v_other_faculty_id, 'faculty'),
           (v_admin_id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;

    -- Create Exam Session A (owned by faculty_id)
    INSERT INTO public.sessions (creator_id, code, title, status, is_exam)
    VALUES (v_faculty_id, 'EXAM100', 'Physics Final Exam', 'live', true)
    RETURNING id INTO v_session_a_id;

    -- Create Questions for Session A
    INSERT INTO public.questions (session_id, title, type, options, correct_answer, points, marks, order_index)
    VALUES (v_session_a_id, 'What is the speed of light?', 'quiz', '["3e8 m/s", "1e6 m/s"]'::jsonb, '3e8 m/s', 5, 5, 1)
    RETURNING id INTO v_q_a1_id;

    INSERT INTO public.questions (session_id, title, type, correct_answer, points, marks, order_index)
    VALUES (v_session_a_id, 'Explain Quantum Superposition', 'quiz', 'Quantum Secret Answer', 10, 10, 2)
    RETURNING id INTO v_q_a2_id;

    -- Create Exam Session B (owned by other_faculty_id)
    INSERT INTO public.sessions (creator_id, code, title, status, is_exam)
    VALUES (v_other_faculty_id, 'EXAM200', 'Chemistry Exam', 'live', true)
    RETURNING id INTO v_session_b_id;

    INSERT INTO public.questions (session_id, title, type, correct_answer, points, marks, order_index)
    VALUES (v_session_b_id, 'Molar mass of water?', 'quiz', '18.015 g/mol', 5, 5, 1)
    RETURNING id INTO v_q_b1_id;

    RAISE NOTICE 'Fixtures created: Session A=%, Session B=%', v_session_a_id, v_session_b_id;

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [2/11] Testing Direct Write Revocations (Table Grants) ---';
    -- ------------------------------------------------------------------------

    -- Verify anon has no INSERT on participants
    BEGIN
        v_error_caught := false;
        EXECUTE 'SET ROLE anon';
        EXECUTE format('INSERT INTO public.participants (session_id, name) VALUES (%L, ''Hacker'')', v_session_a_id);
    EXCEPTION WHEN insufficient_privilege THEN
        v_error_caught := true;
    END;
    RESET ROLE;
    IF NOT v_error_caught THEN RAISE EXCEPTION 'FAIL: anon was able to directly INSERT into participants!'; END IF;

    -- Verify anon has no INSERT on responses
    BEGIN
        v_error_caught := false;
        EXECUTE 'SET ROLE anon';
        EXECUTE format('INSERT INTO public.responses (question_id, participant_id, answer) VALUES (%L, gen_random_uuid(), ''fake'')', v_q_a1_id);
    EXCEPTION WHEN insufficient_privilege THEN
        v_error_caught := true;
    END;
    RESET ROLE;
    IF NOT v_error_caught THEN RAISE EXCEPTION 'FAIL: anon was able to directly INSERT into responses!'; END IF;

    -- Verify anon has no INSERT on exam_integrity_events
    BEGIN
        v_error_caught := false;
        EXECUTE 'SET ROLE anon';
        EXECUTE format('INSERT INTO public.exam_integrity_events (session_id, participant_id, event_type) VALUES (%L, gen_random_uuid(), ''WINDOW_BLUR'')', v_session_a_id);
    EXCEPTION WHEN insufficient_privilege THEN
        v_error_caught := true;
    END;
    RESET ROLE;
    IF NOT v_error_caught THEN RAISE EXCEPTION 'FAIL: anon was able to directly INSERT into exam_integrity_events!'; END IF;

    -- Verify anon has no INSERT on exam_heartbeats
    BEGIN
        v_error_caught := false;
        EXECUTE 'SET ROLE anon';
        EXECUTE format('INSERT INTO public.exam_heartbeats (session_id, participant_id, latency_ms) VALUES (%L, gen_random_uuid(), 50)', v_session_a_id);
    EXCEPTION WHEN insufficient_privilege THEN
        v_error_caught := true;
    END;
    RESET ROLE;
    IF NOT v_error_caught THEN RAISE EXCEPTION 'FAIL: anon was able to directly INSERT into exam_heartbeats!'; END IF;

    -- Verify authenticated user also has no direct INSERT
    BEGIN
        v_error_caught := false;
        EXECUTE 'SET ROLE authenticated';
        EXECUTE format('INSERT INTO public.responses (question_id, participant_id, answer) VALUES (%L, gen_random_uuid(), ''fake'')', v_q_a1_id);
    EXCEPTION WHEN insufficient_privilege THEN
        v_error_caught := true;
    END;
    RESET ROLE;
    IF NOT v_error_caught THEN RAISE EXCEPTION 'FAIL: authenticated was able to directly INSERT into responses!'; END IF;

    RAISE NOTICE 'PASS: Direct write operations are strictly revoked from anon and authenticated.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [3/11] Testing Cryptographic Participant Token Issuance ---';
    -- ------------------------------------------------------------------------

    -- Alice joins Session A
    v_join_alice := public.join_session('EXAM100', 'Alice Student');
    v_p_alice_id := (v_join_alice->>'participant_id')::UUID;
    v_p_alice_token := v_join_alice->>'participant_token';

    IF length(v_p_alice_token) <> 64 THEN
        RAISE EXCEPTION 'FAIL: Alice raw token length is % (expected 64)', length(v_p_alice_token);
    END IF;

    -- Verify hash in table
    SELECT COUNT(*) INTO v_count
    FROM public.participants
    WHERE id = v_p_alice_id
      AND participant_token_hash = encode(digest(v_p_alice_token, 'sha256'), 'hex');

    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FAIL: participant_token_hash does not match sha256 digest of raw token!';
    END IF;

    -- Bob joins Session A
    v_join_bob := public.join_session('EXAM100', 'Bob Student');
    v_p_bob_id := (v_join_bob->>'participant_id')::UUID;
    v_p_bob_token := v_join_bob->>'participant_token';

    IF v_p_alice_token = v_p_bob_token THEN
        RAISE EXCEPTION 'FAIL: Tokens must be uniquely and cryptographically generated!';
    END IF;

    -- Ensure token column is not visible to anon direct SELECT
    BEGIN
        v_error_caught := false;
        EXECUTE 'SET ROLE anon';
        EXECUTE 'SELECT participant_token_hash FROM public.participants';
    EXCEPTION WHEN insufficient_privilege THEN
        v_error_caught := true;
    END;
    RESET ROLE;
    IF NOT v_error_caught THEN RAISE EXCEPTION 'FAIL: participant_token_hash column is directly visible to anon!'; END IF;

    -- Ensure token column is not visible to authenticated direct SELECT
    BEGIN
        v_error_caught := false;
        EXECUTE 'SET ROLE authenticated';
        EXECUTE 'SELECT participant_token_hash FROM public.participants';
    EXCEPTION WHEN insufficient_privilege THEN
        v_error_caught := true;
    END;
    RESET ROLE;
    IF NOT v_error_caught THEN RAISE EXCEPTION 'FAIL: participant_token_hash column is directly visible to authenticated!'; END IF;

    RAISE NOTICE 'PASS: join_session issues 256-bit cryptographic tokens and hides hashes.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [4/11] Testing student_questions View Answer Masking ---';
    -- ------------------------------------------------------------------------

    -- Test 1: Anonymous student querying live session -> correct_answer MUST BE NULL
    EXECUTE 'SET ROLE anon';
    SELECT correct_answer INTO v_correct_answer
    FROM public.student_questions
    WHERE id = v_q_a1_id;
    RESET ROLE;

    IF v_correct_answer IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: student_questions exposed correct_answer (%) to anon during live session!', v_correct_answer;
    END IF;

    -- Test 2: Authenticated student (non-owner) querying live session -> correct_answer MUST BE NULL
    EXECUTE 'SET ROLE authenticated';
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "email": "student@kct.ac.in", "email_verified": true}', v_student_id), true);
    SELECT correct_answer INTO v_correct_answer
    FROM public.student_questions
    WHERE id = v_q_a1_id;
    RESET ROLE;

    IF v_correct_answer IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: student_questions exposed correct_answer (%) to student during live session!', v_correct_answer;
    END IF;

    -- Test 3: Other faculty member (non-owner) querying live session -> correct_answer MUST BE NULL
    EXECUTE 'SET ROLE authenticated';
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "email": "prof2@kct.ac.in", "email_verified": true}', v_other_faculty_id), true);
    SELECT correct_answer INTO v_correct_answer
    FROM public.student_questions
    WHERE id = v_q_a1_id;
    RESET ROLE;

    IF v_correct_answer IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: student_questions exposed correct_answer (%) to non-owner faculty!', v_correct_answer;
    END IF;

    -- Test 4: Faculty owner querying their session -> correct_answer IS VISIBLE
    EXECUTE 'SET ROLE authenticated';
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "email": "prof1@kct.ac.in", "email_verified": true}', v_faculty_id), true);
    SELECT correct_answer INTO v_correct_answer
    FROM public.student_questions
    WHERE id = v_q_a1_id;
    RESET ROLE;

    IF v_correct_answer <> '3e8 m/s' THEN
        RAISE EXCEPTION 'FAIL: Faculty owner could not view correct_answer! Got: %', v_correct_answer;
    END IF;

    -- Test 5: Platform admin querying -> correct_answer IS VISIBLE
    EXECUTE 'SET ROLE authenticated';
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "email": "admin@kct.ac.in", "email_verified": true}', v_admin_id), true);
    SELECT correct_answer INTO v_correct_answer
    FROM public.student_questions
    WHERE id = v_q_a1_id;
    RESET ROLE;

    IF v_correct_answer <> '3e8 m/s' THEN
        RAISE EXCEPTION 'FAIL: Platform admin could not view correct_answer! Got: %', v_correct_answer;
    END IF;

    RAISE NOTICE 'PASS: student_questions view securely masks answers from students and non-owners.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [5/11] Testing submit_response RPC & Cross-Session Protection ---';
    -- ------------------------------------------------------------------------

    -- Alice submits answer to Question A1 with valid token -> SUCCESS
    v_res := public.submit_response(v_p_alice_id, v_session_a_id, v_p_alice_token, v_q_a1_id, '3e8 m/s');
    IF (v_res->>'status') <> 'success' THEN
        RAISE EXCEPTION 'FAIL: Alice submit_response failed: %', v_res;
    END IF;

    -- Duplicate submission on same question -> Idempotent
    v_res := public.submit_response(v_p_alice_id, v_session_a_id, v_p_alice_token, v_q_a1_id, 'Changed Answer');
    SELECT COUNT(*) INTO v_count FROM public.responses WHERE participant_id = v_p_alice_id AND question_id = v_q_a1_id;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FAIL: Duplicate submission created extra record (count = %)', v_count;
    END IF;

    -- CROSS-SESSION INJECTION: Submit Question B1 (Chemistry) to Session A -> MUST BE REJECTED
    BEGIN
        v_error_caught := false;
        PERFORM public.submit_response(v_p_alice_id, v_session_a_id, v_p_alice_token, v_q_b1_id, 'Injected Answer');
    EXCEPTION WHEN others THEN
        v_error_caught := true;
    END;
    IF NOT v_error_caught THEN
        RAISE EXCEPTION 'FAIL: submit_response accepted question from another session!';
    END IF;

    -- INVALID TOKEN: Alice tries Bob token -> MUST BE REJECTED
    BEGIN
        v_error_caught := false;
        PERFORM public.submit_response(v_p_alice_id, v_session_a_id, v_p_bob_token, v_q_a2_id, 'My answer');
    EXCEPTION WHEN others THEN
        v_error_caught := true;
    END;
    IF NOT v_error_caught THEN
        RAISE EXCEPTION 'FAIL: submit_response accepted mismatched participant token!';
    END IF;

    RAISE NOTICE 'PASS: submit_response enforces valid tokens, prevents cross-session injection, and enforces single submission.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [6/11] Testing get_participant_responses RPC Isolation ---';
    -- ------------------------------------------------------------------------

    -- Alice retrieves own responses
    SELECT COUNT(*) INTO v_count
    FROM public.get_participant_responses(v_p_alice_id, v_session_a_id, v_p_alice_token);
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'FAIL: Alice could not retrieve her own response!';
    END IF;

    -- Bob attempts to read Alice's responses with Bob's token -> MUST BE REJECTED
    BEGIN
        v_error_caught := false;
        PERFORM * FROM public.get_participant_responses(v_p_alice_id, v_session_a_id, v_p_bob_token);
    EXCEPTION WHEN others THEN
        v_error_caught := true;
    END;
    IF NOT v_error_caught THEN
        RAISE EXCEPTION 'FAIL: get_participant_responses allowed Bob token to read Alice responses!';
    END IF;

    RAISE NOTICE 'PASS: get_participant_responses enforces participant token isolation.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [7/11] Testing record_exam_integrity_event Deduplication & Rate Limiting ---';
    -- ------------------------------------------------------------------------

    -- First event -> SUCCESS
    v_res := public.record_exam_integrity_event(v_p_alice_id, v_session_a_id, v_p_alice_token, 'WINDOW_BLUR', v_q_a1_id, 3);
    IF (v_res->>'status') <> 'success' THEN
        RAISE EXCEPTION 'FAIL: record_exam_integrity_event failed: %', v_res;
    END IF;

    -- Immediate duplicate within 2 seconds -> DUPLICATE_SUPPRESSED
    v_res := public.record_exam_integrity_event(v_p_alice_id, v_session_a_id, v_p_alice_token, 'WINDOW_BLUR', v_q_a1_id, 3);
    IF (v_res->>'reason') <> 'duplicate_suppressed' THEN
        RAISE EXCEPTION 'FAIL: Duplicate event was not suppressed! Got: %', v_res;
    END IF;

    -- Rate limiting test: spam 15 distinct event records
    FOR i IN 1..15 LOOP
        INSERT INTO public.exam_integrity_events (session_id, participant_id, event_type, timestamp)
        VALUES (v_session_a_id, v_p_alice_id, 'KEYBOARD_SHORTCUT', now());
    END LOOP;

    -- Next event should be throttled
    v_res := public.record_exam_integrity_event(v_p_alice_id, v_session_a_id, v_p_alice_token, 'PAGE_HIDDEN');
    IF (v_res->>'reason') <> 'rate_limit_exceeded' THEN
        RAISE EXCEPTION 'FAIL: Rate limit was not enforced! Got: %', v_res;
    END IF;

    -- Invalid event type -> REJECTED
    BEGIN
        v_error_caught := false;
        PERFORM public.record_exam_integrity_event(v_p_alice_id, v_session_a_id, v_p_alice_token, 'ILLEGAL_ACTION');
    EXCEPTION WHEN others THEN
        v_error_caught := true;
    END;
    IF NOT v_error_caught THEN
        RAISE EXCEPTION 'FAIL: Invalid telemetry event type was accepted!';
    END IF;

    RAISE NOTICE 'PASS: Telemetry deduplication, rate limiting, and event validation confirmed.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [8/11] Testing record_exam_heartbeat Throttling & Numeric Bounds ---';
    -- ------------------------------------------------------------------------

    -- First heartbeat with out-of-bound inputs: latency = -100, downlink = 999999
    v_res := public.record_exam_heartbeat(v_p_alice_id, v_session_a_id, v_p_alice_token, -100, 999999.0, 'wifi');
    IF (v_res->>'status') <> 'success' THEN
        RAISE EXCEPTION 'FAIL: record_exam_heartbeat failed: %', v_res;
    END IF;

    -- Verify bounds were clamped
    SELECT latency_ms, downlink_mbps INTO v_clamped_lat, v_clamped_down
    FROM public.exam_heartbeats
    WHERE participant_id = v_p_alice_id
    ORDER BY timestamp DESC
    LIMIT 1;

    IF v_clamped_lat <> 0 OR v_clamped_down <> 10000.0 THEN
        RAISE EXCEPTION 'FAIL: Heartbeat numeric inputs were not clamped! Latency=%, Downlink=%', v_clamped_lat, v_clamped_down;
    END IF;

    -- Immediate second heartbeat (< 4 seconds) -> THROTTLED
    v_res := public.record_exam_heartbeat(v_p_alice_id, v_session_a_id, v_p_alice_token, 50, 10.0, 'wifi');
    IF (v_res->>'reason') <> 'heartbeat_frequency_exceeded' THEN
        RAISE EXCEPTION 'FAIL: Heartbeat was not throttled within 4 seconds! Got: %', v_res;
    END IF;

    RAISE NOTICE 'PASS: Heartbeat rate limiting and numeric boundary clamping confirmed.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [9/11] Testing WAF Tables Protection & is_platform_admin() ---';
    -- ------------------------------------------------------------------------

    -- Populate sample WAF data
    INSERT INTO public.waf_metrics (bucket_hour, total_packets, threats_blocked)
    VALUES (date_trunc('hour', now()), 100, 5)
    ON CONFLICT (bucket_hour) DO NOTHING;

    -- Test 1: Unauthenticated anon cannot read WAF metrics (denied at table level)
    BEGIN
        v_error_caught := false;
        EXECUTE 'SET ROLE anon';
        EXECUTE 'SELECT COUNT(*) FROM public.waf_metrics';
    EXCEPTION WHEN insufficient_privilege THEN
        v_error_caught := true;
    END;
    RESET ROLE;
    IF NOT v_error_caught THEN
        RAISE EXCEPTION 'FAIL: anon was granted access to WAF metrics!';
    END IF;

    -- Test 2: Authenticated non-admin faculty cannot read WAF metrics
    EXECUTE 'SET ROLE authenticated';
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "email": "prof1@kct.ac.in", "email_verified": true}', v_faculty_id), true);
    SELECT COUNT(*) INTO v_count FROM public.waf_metrics;
    RESET ROLE;
    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL: Non-admin faculty was able to read WAF metrics! (count = %)', v_count;
    END IF;

    -- Test 3: Verified platform admin CAN read WAF metrics
    EXECUTE 'SET ROLE authenticated';
    PERFORM set_config('request.jwt.claims', format('{"sub": "%s", "email": "admin@kct.ac.in", "email_verified": true}', v_admin_id), true);
    SELECT COUNT(*) INTO v_count FROM public.waf_metrics;
    RESET ROLE;
    IF v_count = 0 THEN
        RAISE EXCEPTION 'FAIL: Platform admin was denied reading WAF metrics!';
    END IF;

    RAISE NOTICE 'PASS: WAF tables are restricted to verified platform admins only.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [10/11] Testing Realtime Publication Hardening ---';
    -- ------------------------------------------------------------------------

    SELECT COUNT(*) INTO v_count
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename IN ('questions', 'responses');

    IF v_count <> 0 THEN
        RAISE EXCEPTION 'FAIL: questions or responses are still exposed in supabase_realtime publication! (count = %)', v_count;
    END IF;

    SELECT COUNT(*) INTO v_count
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'sessions';

    IF v_count = 0 THEN
        RAISE EXCEPTION 'FAIL: sessions table is missing from supabase_realtime publication!';
    END IF;

    RAISE NOTICE 'PASS: Realtime WAL broadcast excludes questions/responses while preserving sessions.';

    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- [11/11] Testing Historical Participant NULL Token Hash Recovery ---';
    -- ------------------------------------------------------------------------

    -- Simulate legacy participant from earlier migration with NULL hash
    INSERT INTO public.participants (session_id, name, participant_token_hash)
    VALUES (v_session_a_id, 'Legacy Student', NULL)
    RETURNING id INTO v_p_alice_id;

    -- Calling telemetry or submit with legacy NULL hash -> Fails safely
    BEGIN
        v_error_caught := false;
        PERFORM public.submit_response(v_p_alice_id, v_session_a_id, 'any-token', v_q_a1_id, 'Answer');
    EXCEPTION WHEN others THEN
        v_error_caught := true;
    END;
    IF NOT v_error_caught THEN
        RAISE EXCEPTION 'FAIL: submit_response accepted legacy participant with NULL token hash!';
    END IF;

    -- Legacy participant calls join_session with same name -> safely issues fresh token and new record
    v_join_alice := public.join_session('EXAM100', 'Legacy Student');
    v_p_alice_id := (v_join_alice->>'participant_id')::UUID;
    v_p_alice_token := v_join_alice->>'participant_token';

    -- Now submit succeeds
    v_res := public.submit_response(v_p_alice_id, v_session_a_id, v_p_alice_token, v_q_a2_id, 'Restored Answer');
    IF (v_res->>'status') <> 'success' THEN
        RAISE EXCEPTION 'FAIL: Re-joined legacy participant could not submit response: %', v_res;
    END IF;

    RAISE NOTICE 'PASS: Legacy participants with NULL token hash fail closed and recover cleanly via join_session.';

    RAISE NOTICE '=======================================================';
    RAISE NOTICE 'ALL 11 REAL DATABASE SECURITY TESTS PASSED PERFECTLY!';
    RAISE NOTICE '=======================================================';
END;
$$;
