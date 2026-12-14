-- Migration: 20261214193000_fix_account_verifications_rls_and_sso.sql
-- Description: Allow verified institutional SSO providers (microsoft.com, google.com)
--              with @kct.ac.in email + admin role in is_platform_admin(), so Microsoft SSO
--              admins can persist account_verifications without RLS failures.

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid text;
    v_claims jsonb;
    v_email text;
    v_email_verified boolean;
    v_provider text;
BEGIN
    BEGIN
        v_uid := public.auth_uid();
    EXCEPTION WHEN others THEN
        RETURN false;
    END;
    IF v_uid IS NULL OR v_uid = '' THEN
        RETURN false;
    END IF;

    BEGIN
        v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
    EXCEPTION WHEN others THEN
        RETURN false;
    END;
    IF v_claims IS NULL THEN
        RETURN false;
    END IF;

    v_email_verified := lower(coalesce(v_claims ->> 'email_verified', 'false')) = 'true';
    v_provider := lower(coalesce(v_claims -> 'firebase' ->> 'sign_in_provider', ''));

    -- Require either Firebase email_verified=true or institutional SSO (microsoft.com / google.com)
    IF NOT (v_email_verified OR v_provider IN ('microsoft.com', 'google.com')) THEN
        RETURN false;
    END IF;

    v_email := lower(btrim(coalesce(v_claims ->> 'email', '')));
    IF v_email !~ '^[^@[:space:]]+@kct\.ac\.in$' THEN
        RETURN false;
    END IF;

    RETURN public.has_role(v_uid, 'admin'::public.app_role);
END;
$$;
