-- ============================================================================
-- Migration: 20261022000000_harden_security_and_telemetry.sql
-- Description: Comprehensive hardening for anonymous participant tokens,
--              concurrency-safe telemetry, answer protection, cross-session
--              isolation, and least-privilege RLS policies.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Schema Extensions: Cryptographic Participant Tokens
-- ----------------------------------------------------------------------------

-- Add participant token hash column (stores ONLY sha256 hex digest, never raw tokens)
ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS participant_token_hash TEXT;

-- Index for fast token lookups under participant row locks
CREATE INDEX IF NOT EXISTS idx_participants_id_session_id
  ON public.participants (id, session_id);

-- Restrict direct column visibility on participants: hide token hash from all client roles
REVOKE ALL ON public.participants FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, session_id, name, joined_at) ON public.participants TO anon;
GRANT SELECT (id, session_id, name, joined_at, risk_score, risk_level) ON public.participants TO authenticated;
GRANT ALL ON public.participants TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Revoke Direct Write Privileges on Protected Tables
-- ----------------------------------------------------------------------------

-- Students must write through validated SECURITY DEFINER RPCs only
REVOKE INSERT, UPDATE, DELETE ON public.participants FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.responses FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.exam_integrity_events FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.exam_heartbeats FROM PUBLIC, anon, authenticated;

-- Direct SELECT permissions
GRANT SELECT ON public.exam_integrity_events TO authenticated;
GRANT SELECT ON public.exam_heartbeats TO authenticated;
GRANT ALL ON public.exam_integrity_events TO service_role;
GRANT ALL ON public.exam_heartbeats TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Realtime Hardening: Prevent WAL Replication Answer & Telemetry Leaks
-- ----------------------------------------------------------------------------

-- Remove questions and responses from global WAL broadcast
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'questions'
    ) THEN
        ALTER PUBLICATION supabase_realtime DROP TABLE public.questions;
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'responses'
    ) THEN
        ALTER PUBLICATION supabase_realtime DROP TABLE public.responses;
    END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Secure Student Questions View (Masks correct_answer During Live Exams/Quizzes)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.student_questions
WITH (security_barrier = true)
AS
SELECT
    q.id,
    q.session_id,
    q.type,
    q.title,
    q.options,
    q.order_index,
    q.image_url,
    q.points,
    q.marks,
    CASE
        WHEN s.creator_id = public.auth_uid() OR public.is_platform_admin() THEN q.correct_answer
        WHEN s.status = 'ended' THEN q.correct_answer
        ELSE NULL
    END AS correct_answer
FROM public.questions q
JOIN public.sessions s ON s.id = q.session_id
WHERE s.status = 'live'
   OR s.creator_id = public.auth_uid()
   OR public.is_platform_admin();

GRANT SELECT ON public.student_questions TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Row Level Security Policies (Using Verified creator_id Ownership)
-- ----------------------------------------------------------------------------

-- 5.1 SESSIONS
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view sessions" ON public.sessions;
DROP POLICY IF EXISTS "Public view active or owned sessions" ON public.sessions;
CREATE POLICY "Public view active or owned sessions" ON public.sessions
  FOR SELECT USING (
    status = 'live'
    OR creator_id = public.auth_uid()
    OR public.is_platform_admin()
  );

-- 5.2 QUESTIONS
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone view questions" ON public.questions;
DROP POLICY IF EXISTS "Faculty view own questions" ON public.questions;
CREATE POLICY "Faculty view own questions" ON public.questions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_id
        AND (s.creator_id = public.auth_uid() OR public.is_platform_admin())
    )
  );

-- 5.3 RESPONSES
ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone view responses" ON public.responses;
DROP POLICY IF EXISTS "Faculty and active non-exam view responses" ON public.responses;
CREATE POLICY "Faculty and active non-exam view responses" ON public.responses
  FOR SELECT USING (
    -- Faculty creator or platform admin can always view all responses for their sessions
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = (SELECT q.session_id FROM public.questions q WHERE q.id = question_id)
        AND (s.creator_id = public.auth_uid() OR public.is_platform_admin())
    )
    OR
    -- Anonymous embed view can only view responses for active, non-exam sessions
    EXISTS (
      SELECT 1 FROM public.sessions s
      JOIN public.questions q ON q.session_id = s.id
      WHERE q.id = question_id
        AND s.status = 'live'
        AND COALESCE(s.is_exam, false) = false
    )
  );

-- 5.4 EXAM INTEGRITY EVENTS
ALTER TABLE public.exam_integrity_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view integrity events" ON public.exam_integrity_events;
DROP POLICY IF EXISTS "Faculty view own session integrity events" ON public.exam_integrity_events;
CREATE POLICY "Faculty view own session integrity events" ON public.exam_integrity_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_id
        AND (s.creator_id = public.auth_uid() OR public.is_platform_admin())
    )
  );

-- 5.5 EXAM HEARTBEATS
ALTER TABLE public.exam_heartbeats ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view heartbeats" ON public.exam_heartbeats;
DROP POLICY IF EXISTS "Faculty view own session heartbeats" ON public.exam_heartbeats;
CREATE POLICY "Faculty view own session heartbeats" ON public.exam_heartbeats
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_id
        AND (s.creator_id = public.auth_uid() OR public.is_platform_admin())
    )
  );

-- 5.6 WAF TABLES (Hardened to Platform Admin Only)
ALTER TABLE public.waf_metrics ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow authenticated read waf_metrics" ON public.waf_metrics;
DROP POLICY IF EXISTS "Platform admin read waf_metrics" ON public.waf_metrics;
CREATE POLICY "Platform admin read waf_metrics" ON public.waf_metrics
  FOR SELECT TO authenticated
  USING (public.is_platform_admin());

ALTER TABLE public.waf_security_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow authenticated read waf_security_logs" ON public.waf_security_logs;
DROP POLICY IF EXISTS "Platform admin read waf_security_logs" ON public.waf_security_logs;
CREATE POLICY "Platform admin read waf_security_logs" ON public.waf_security_logs
  FOR SELECT TO authenticated
  USING (public.is_platform_admin());

-- ----------------------------------------------------------------------------
-- 6. Core Protected RPCs
-- ----------------------------------------------------------------------------

-- 6.1 RPC: join_session (Atomic, Cryptographic Token Issuance)
CREATE OR REPLACE FUNCTION public.join_session(
    p_session_code TEXT,
    p_student_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_session_id UUID;
    v_session_status public.session_status;
    v_clean_name TEXT;
    v_participant_id UUID;
    v_raw_token TEXT;
    v_token_hash TEXT;
BEGIN
    v_clean_name := btrim(COALESCE(p_student_name, ''));
    IF length(v_clean_name) < 2 OR length(v_clean_name) > 60 THEN
        RAISE EXCEPTION 'Invalid student name' USING ERRCODE = '22023';
    END IF;

    -- Lock session row in shared mode to prevent races with ending sessions
    SELECT id, status INTO v_session_id, v_session_status
    FROM public.sessions
    WHERE upper(code) = upper(btrim(p_session_code))
    FOR SHARE;

    IF v_session_id IS NULL THEN
        RAISE EXCEPTION 'Session not found' USING ERRCODE = '02000';
    END IF;

    IF v_session_status <> 'live' THEN
        RAISE EXCEPTION 'Session is not currently accepting participants' USING ERRCODE = '22000';
    END IF;

    -- Generate 256-bit cryptographic token (64 hex characters)
    v_raw_token := encode(gen_random_bytes(32), 'hex');
    v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

    -- Insert participant atomically
    INSERT INTO public.participants (session_id, name, participant_token_hash)
    VALUES (v_session_id, v_clean_name, v_token_hash)
    RETURNING id INTO v_participant_id;

    RETURN jsonb_build_object(
        'participant_id', v_participant_id,
        'session_id', v_session_id,
        'participant_token', v_raw_token
    );
END;
$$;

-- 6.2 RPC: record_exam_integrity_event (Row-locked, Deduplicated, Rate-limited)
CREATE OR REPLACE FUNCTION public.record_exam_integrity_event(
    p_participant_id UUID,
    p_session_id UUID,
    p_participant_token TEXT,
    p_event_type TEXT,
    p_question_id UUID DEFAULT NULL,
    p_duration_seconds INTEGER DEFAULT NULL,
    p_client_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_expected_hash TEXT;
    v_session_status public.session_status;
    v_is_exam BOOLEAN;
    v_recent_events INT;
    v_is_duplicate BOOLEAN;
    v_allowed_events TEXT[] := ARRAY['FULLSCREEN_EXITED', 'PAGE_HIDDEN', 'WINDOW_BLUR', 'COPY_ATTEMPT', 'RIGHT_CLICK', 'HEARTBEAT', 'KEYBOARD_SHORTCUT', 'NETWORK_ONLINE', 'NETWORK_OFFLINE', 'CONNECTION_RESTORED'];
BEGIN
    IF NOT (p_event_type = ANY(v_allowed_events)) THEN
        RAISE EXCEPTION 'Invalid telemetry event type' USING ERRCODE = '22023';
    END IF;

    -- Shared lock on session: verify active exam
    SELECT status, is_exam INTO v_session_status, v_is_exam
    FROM public.sessions
    WHERE id = p_session_id
    FOR SHARE;

    IF v_session_status <> 'live' OR NOT COALESCE(v_is_exam, false) THEN
        RETURN jsonb_build_object('status', 'ignored', 'reason', 'session_not_exam_active');
    END IF;

    -- Row lock on participant: serializes concurrent requests from same participant
    SELECT participant_token_hash INTO v_expected_hash
    FROM public.participants
    WHERE id = p_participant_id AND session_id = p_session_id
    FOR UPDATE;

    IF v_expected_hash IS NULL OR p_participant_token IS NULL THEN
        RAISE EXCEPTION 'Access denied: invalid participant credentials' USING ERRCODE = '42501';
    END IF;

    IF encode(digest(p_participant_token, 'sha256'), 'hex') <> v_expected_hash THEN
        RAISE EXCEPTION 'Access denied: participant token verification failed' USING ERRCODE = '42501';
    END IF;

    -- Concurrency-safe duplicate suppression within 2 seconds
    SELECT EXISTS (
        SELECT 1 FROM public.exam_integrity_events
        WHERE participant_id = p_participant_id
          AND event_type = p_event_type
          AND timestamp >= (now() - INTERVAL '2 seconds')
    ) INTO v_is_duplicate;

    IF v_is_duplicate THEN
        RETURN jsonb_build_object('status', 'ignored', 'reason', 'duplicate_suppressed');
    END IF;

    -- Concurrency-safe rate limit: max 15 events per 10 seconds
    SELECT COUNT(*) INTO v_recent_events
    FROM public.exam_integrity_events
    WHERE participant_id = p_participant_id
      AND timestamp >= (now() - INTERVAL '10 seconds');

    IF v_recent_events >= 15 THEN
        RETURN jsonb_build_object('status', 'throttled', 'reason', 'rate_limit_exceeded');
    END IF;

    -- Insert verified telemetry event (trigger will calculate risk safely)
    INSERT INTO public.exam_integrity_events (
        session_id, participant_id, event_type, question_id,
        duration_seconds, client_metadata, timestamp
    ) VALUES (
        p_session_id, p_participant_id, p_event_type, p_question_id,
        p_duration_seconds, COALESCE(p_client_metadata, '{}'::jsonb), now()
    );

    RETURN jsonb_build_object('status', 'success');
END;
$$;

-- 6.3 RPC: record_exam_heartbeat (Validated Latency & Downlink, Row-Locked)
CREATE OR REPLACE FUNCTION public.record_exam_heartbeat(
    p_participant_id UUID,
    p_session_id UUID,
    p_participant_token TEXT,
    p_latency_ms INTEGER DEFAULT NULL,
    p_downlink_mbps FLOAT DEFAULT NULL,
    p_connection_type TEXT DEFAULT 'unknown'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_expected_hash TEXT;
    v_session_status public.session_status;
    v_is_exam BOOLEAN;
    v_status TEXT;
    v_safe_latency INT;
    v_safe_downlink FLOAT;
    v_recent_heartbeats INT;
BEGIN
    -- Shared lock on session
    SELECT status, is_exam INTO v_session_status, v_is_exam
    FROM public.sessions WHERE id = p_session_id FOR SHARE;

    IF v_session_status <> 'live' OR NOT COALESCE(v_is_exam, false) THEN
        RETURN jsonb_build_object('status', 'ignored', 'reason', 'session_not_exam_active');
    END IF;

    -- Row lock on participant
    SELECT participant_token_hash INTO v_expected_hash
    FROM public.participants WHERE id = p_participant_id AND session_id = p_session_id FOR UPDATE;

    IF v_expected_hash IS NULL OR encode(digest(p_participant_token, 'sha256'), 'hex') <> v_expected_hash THEN
        RAISE EXCEPTION 'Access denied: participant token verification failed' USING ERRCODE = '42501';
    END IF;

    -- Heartbeat rate limiting: max 1 per 4 seconds
    SELECT COUNT(*) INTO v_recent_heartbeats
    FROM public.exam_heartbeats
    WHERE participant_id = p_participant_id
      AND timestamp >= (now() - INTERVAL '4 seconds');

    IF v_recent_heartbeats >= 1 THEN
        RETURN jsonb_build_object('status', 'throttled', 'reason', 'heartbeat_frequency_exceeded');
    END IF;

    -- Validate bounds
    v_safe_latency := CASE
        WHEN p_latency_ms IS NULL THEN NULL
        WHEN p_latency_ms < 0 THEN 0
        WHEN p_latency_ms > 60000 THEN 60000
        ELSE p_latency_ms
    END;

    v_safe_downlink := CASE
        WHEN p_downlink_mbps IS NULL THEN NULL
        WHEN p_downlink_mbps < 0.0 THEN 0.0
        WHEN p_downlink_mbps > 10000.0 THEN 10000.0
        ELSE p_downlink_mbps
    END;

    v_status := CASE WHEN v_safe_latency IS NULL OR v_safe_latency <= 250 THEN 'stable' ELSE 'unstable' END;

    INSERT INTO public.exam_heartbeats (
        session_id, participant_id, latency_ms, downlink_mbps, connection_type, status, timestamp
    ) VALUES (
        p_session_id, p_participant_id, v_safe_latency, v_safe_downlink,
        btrim(COALESCE(p_connection_type, 'unknown')), v_status, now()
    );

    RETURN jsonb_build_object('status', 'success');
END;
$$;

-- 6.4 RPC: submit_response (Scoped Question Verification & Fair Play)
CREATE OR REPLACE FUNCTION public.submit_response(
    p_participant_id UUID,
    p_session_id UUID,
    p_participant_token TEXT,
    p_question_id UUID,
    p_answer TEXT,
    p_image_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_expected_hash TEXT;
    v_session_status public.session_status;
    v_verified_qid UUID;
    v_clean_answer TEXT;
BEGIN
    v_clean_answer := btrim(COALESCE(p_answer, ''));
    IF v_clean_answer = '' AND p_image_url IS NULL THEN
        RAISE EXCEPTION 'Answer cannot be empty' USING ERRCODE = '22023';
    END IF;

    -- Shared lock on session
    SELECT status INTO v_session_status
    FROM public.sessions WHERE id = p_session_id FOR SHARE;

    IF v_session_status <> 'live' THEN
        RAISE EXCEPTION 'Session is not live' USING ERRCODE = '22000';
    END IF;

    -- Verify question belongs to this session
    SELECT id INTO v_verified_qid
    FROM public.questions
    WHERE id = p_question_id AND session_id = p_session_id;

    IF v_verified_qid IS NULL THEN
        RAISE EXCEPTION 'Question does not belong to this session' USING ERRCODE = '22023';
    END IF;

    -- Row lock on participant
    SELECT participant_token_hash INTO v_expected_hash
    FROM public.participants WHERE id = p_participant_id AND session_id = p_session_id FOR UPDATE;

    IF v_expected_hash IS NULL OR encode(digest(p_participant_token, 'sha256'), 'hex') <> v_expected_hash THEN
        RAISE EXCEPTION 'Access denied: participant token verification failed' USING ERRCODE = '42501';
    END IF;

    -- Enforce unique submission per question and participant
    INSERT INTO public.responses (question_id, participant_id, answer, image_url, created_at)
    VALUES (p_question_id, p_participant_id, v_clean_answer, p_image_url, now())
    ON CONFLICT (question_id, participant_id) DO NOTHING;

    RETURN jsonb_build_object('status', 'success');
END;
$$;

-- 6.5 RPC: get_participant_responses (Restores Own Answer Badges On Refresh)
CREATE OR REPLACE FUNCTION public.get_participant_responses(
    p_participant_id UUID,
    p_session_id UUID,
    p_participant_token TEXT
)
RETURNS TABLE (question_id UUID, answer TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
    v_expected_hash TEXT;
BEGIN
    SELECT participant_token_hash INTO v_expected_hash
    FROM public.participants WHERE id = p_participant_id AND session_id = p_session_id;

    IF v_expected_hash IS NULL OR encode(digest(p_participant_token, 'sha256'), 'hex') <> v_expected_hash THEN
        RAISE EXCEPTION 'Access denied: participant token verification failed' USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT r.question_id, r.answer
    FROM public.responses r
    JOIN public.questions q ON q.id = r.question_id
    WHERE r.participant_id = p_participant_id
      AND q.session_id = p_session_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Function Execution Privileges
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.join_session(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_session(TEXT, TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_exam_integrity_event(UUID, UUID, TEXT, TEXT, UUID, INTEGER, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_exam_integrity_event(UUID, UUID, TEXT, TEXT, UUID, INTEGER, JSONB) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_exam_heartbeat(UUID, UUID, TEXT, INTEGER, FLOAT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_exam_heartbeat(UUID, UUID, TEXT, INTEGER, FLOAT, TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.submit_response(UUID, UUID, TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_response(UUID, UUID, TEXT, UUID, TEXT, TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_participant_responses(UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_participant_responses(UUID, UUID, TEXT) TO anon, authenticated, service_role;

-- Allow anon to evaluate is_platform_admin() within student_questions view (fails closed to false)
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO anon;

COMMIT;
