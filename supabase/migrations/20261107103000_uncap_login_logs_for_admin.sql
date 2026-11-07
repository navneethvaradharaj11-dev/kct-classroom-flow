-- Migration: 20261107103000_uncap_login_logs_for_admin.sql
-- Description: Allow platform admins to query all login_logs and uncap get_developer_login_logs RPC limit.

-- 1. Ensure platform admin can view all login_logs directly
DROP POLICY IF EXISTS "Admins can view all login logs" ON public.login_logs;

CREATE POLICY "Admins can view all login logs"
    ON public.login_logs
    FOR SELECT
    TO authenticated
    USING (
        public.is_platform_admin()
    );

-- 2. Update get_developer_login_logs to support higher limits (up to 50000 records)
CREATE OR REPLACE FUNCTION public.get_developer_login_logs(
    dev_passkey text DEFAULT NULL,
    p_limit integer DEFAULT 5000
)
RETURNS TABLE (
    id uuid,
    user_id text,
    role text,
    email text,
    login_time timestamptz,
    logout_time timestamptz,
    session_duration text,
    browser text,
    device text,
    operating_system text,
    status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    safe_limit integer;
BEGIN
    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Access denied: unauthorized developer request' USING ERRCODE = '42501';
    END IF;

    safe_limit := CASE
        WHEN p_limit IS NULL OR p_limit <= 0 THEN 50000
        ELSE LEAST(p_limit, 50000)
    END;

    RETURN QUERY
    SELECT
        l.id,
        l.user_id::text,
        l.role::text,
        l.email::text,
        l.login_time,
        l.logout_time,
        l.session_duration::text,
        l.browser::text,
        l.device::text,
        l.operating_system::text,
        l.status::text
    FROM public.login_logs l
    ORDER BY l.login_time DESC
    LIMIT safe_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.get_developer_login_logs(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_developer_login_logs(text, integer) TO authenticated;

