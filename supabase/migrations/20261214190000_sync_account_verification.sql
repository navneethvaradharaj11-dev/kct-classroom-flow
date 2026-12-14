-- Migration: 20261214190000_sync_account_verification.sql
-- Description: Persist institutional account verification in Supabase so verification
--              state syncs across browsers and devices instead of localStorage only.

CREATE TABLE IF NOT EXISTS public.account_verifications (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_by TEXT NOT NULL DEFAULT 'Developer Administrator',
  source TEXT NOT NULL DEFAULT 'admin_override'
);

ALTER TABLE public.account_verifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own account verification" ON public.account_verifications;
CREATE POLICY "Users read own account verification"
  ON public.account_verifications
  FOR SELECT
  TO authenticated
  USING (uid = public.auth_uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "Admins manage account verifications" ON public.account_verifications;
CREATE POLICY "Admins manage account verifications"
  ON public.account_verifications
  FOR ALL
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_verifications TO authenticated;
GRANT ALL ON public.account_verifications TO service_role;
