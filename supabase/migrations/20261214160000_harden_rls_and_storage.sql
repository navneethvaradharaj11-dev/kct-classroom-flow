-- Migration: 20261214160000_harden_rls_and_storage.sql
-- Description: Drop overly permissive allow_all_* RLS policies introduced in
--              20261106194000_secondary_ml_dataset_tables.sql, restrict WAF/integrity
--              table reads, and constrain anonymous response image uploads.

-- 1. Drop the permissive allow_all_* policies that bypassed ownership RLS
DROP POLICY IF EXISTS "allow_all_ml_training_records" ON public.ml_training_records;
DROP POLICY IF EXISTS "allow_all_ml_student_analytics" ON public.ml_student_analytics;
DROP POLICY IF EXISTS "allow_all_ml_topic_performance" ON public.ml_topic_performance;
DROP POLICY IF EXISTS "allow_all_sessions" ON public.sessions;
DROP POLICY IF EXISTS "allow_all_questions" ON public.questions;
DROP POLICY IF EXISTS "allow_all_participants" ON public.participants;
DROP POLICY IF EXISTS "allow_all_responses" ON public.responses;
DROP POLICY IF EXISTS "allow_all_exam_integrity_events" ON public.exam_integrity_events;

-- 2. Restrict ML analytics tables to session-owning faculty
CREATE POLICY "Faculty read own ml_training_records"
  ON public.ml_training_records FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id::text = ml_training_records.session_id::text AND s.creator_id = public.auth_uid()
  ));

DROP POLICY IF EXISTS "Allow authenticated read ml_student_analytics" ON public.ml_student_analytics;
DROP POLICY IF EXISTS "Allow authenticated write ml_student_analytics" ON public.ml_student_analytics;
CREATE POLICY "Faculty manage own ml_student_analytics"
  ON public.ml_student_analytics FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id::text = ml_student_analytics.session_id::text AND s.creator_id = public.auth_uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id::text = ml_student_analytics.session_id::text AND s.creator_id = public.auth_uid()
  ));

DROP POLICY IF EXISTS "Allow authenticated read ml_topic_performance" ON public.ml_topic_performance;
DROP POLICY IF EXISTS "Allow authenticated write ml_topic_performance" ON public.ml_topic_performance;
CREATE POLICY "Faculty manage own ml_topic_performance"
  ON public.ml_topic_performance FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id::text = ml_topic_performance.session_id::text AND s.creator_id = public.auth_uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id::text = ml_topic_performance.session_id::text AND s.creator_id = public.auth_uid()
  ));

-- 3. Restrict exam integrity events & heartbeats SELECT to session-owning faculty
DROP POLICY IF EXISTS "Anyone can view integrity events" ON public.exam_integrity_events;
CREATE POLICY "Faculty view own session integrity events"
  ON public.exam_integrity_events FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id = exam_integrity_events.session_id AND s.creator_id = public.auth_uid()
  ));

DROP POLICY IF EXISTS "Anyone can view heartbeats" ON public.exam_heartbeats;
CREATE POLICY "Faculty view own session heartbeats"
  ON public.exam_heartbeats FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id = exam_heartbeats.session_id AND s.creator_id = public.auth_uid()
  ));

-- 4. Restrict direct SELECT on WAF logs & metrics to platform admins only
--    (Normal ingest goes through SECURITY DEFINER record_waf_event; reads go through admin RPCs)
DROP POLICY IF EXISTS "Allow authenticated read waf_security_logs" ON public.waf_security_logs;
CREATE POLICY "Admins read waf_security_logs"
  ON public.waf_security_logs FOR SELECT TO authenticated
  USING (public.is_platform_admin());

DROP POLICY IF EXISTS "Allow authenticated read waf_metrics" ON public.waf_metrics;
CREATE POLICY "Admins read waf_metrics"
  ON public.waf_metrics FOR SELECT TO authenticated
  USING (public.is_platform_admin());

-- 5. Constrain anonymous response image uploads to image extensions under responses/
DROP POLICY IF EXISTS "Anyone can upload response images" ON storage.objects;
CREATE POLICY "Anyone can upload response images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'question-images'
    AND name ~ '^responses/[A-Za-z0-9_.-]+\.(png|jpg|jpeg|webp|gif)$'
  );
