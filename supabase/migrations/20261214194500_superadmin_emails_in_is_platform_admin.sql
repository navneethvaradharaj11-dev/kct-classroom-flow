-- Migration: 20261214194500_superadmin_emails_in_is_platform_admin.sql
-- Description: Ensure designated institutional superadmin accounts with verified
--              @kct.ac.in or institutional SSO (microsoft.com / google.com) satisfy
--              public.is_platform_admin() even if their user_roles row is 'faculty'.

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

    IF NOT (v_email_verified OR v_provider IN ('microsoft.com', 'google.com')) THEN
        RETURN false;
    END IF;

    v_email := lower(btrim(coalesce(v_claims ->> 'email', '')));
    IF v_email !~ '^[^@[:space:]]+@kct\.ac\.in$' THEN
        RETURN false;
    END IF;

    IF v_email IN ('navneeth.25it@kct.ac.in', 'tharun.25ei@kct.ac.in') THEN
        RETURN true;
    END IF;

    RETURN public.has_role(v_uid, 'admin'::public.app_role);
END;
$$;
