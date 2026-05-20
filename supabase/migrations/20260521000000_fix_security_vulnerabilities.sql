-- Migration: fix_security_vulnerabilities
-- Fixes two critical security vulnerabilities identified in an audit:
--
-- 1. DoS Logic Flaw: The database trigger expected an `ip_hash_secret` in
--    Supabase Vault for HMAC-based IP hashing, but the secret was never
--    created. This caused the trigger to raise an exception on every
--    legitimate survey submission, resulting in a Denial of Service.
--
-- 2. Access Control Bypass: An RLS policy and direct INSERT grants allowed
--    anonymous and authenticated users to insert rows into survey_responses
--    via the PostgREST API, bypassing the CAPTCHA and AI-detection checks
--    enforced exclusively by the submit-survey Edge Function.

-- ============================================================
-- 1. Generate and store the ip_hash_secret in Supabase Vault
--    (idempotent — skipped if the secret already exists)
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'ip_hash_secret') THEN
    PERFORM vault.create_secret(
      encode(gen_random_bytes(32), 'base64'),
      'ip_hash_secret',
      'Key used to HMAC-hash client IPs for rate limiting'
    );
  END IF;
END $$;

-- ============================================================
-- 2. Drop the permissive public insert policy
--    Removes direct PostgREST API insertion capabilities for
--    anon and authenticated roles.
-- ============================================================
DROP POLICY IF EXISTS "anyone submits to published surveys" ON public.survey_responses;

-- ============================================================
-- 3. Revoke direct INSERT grants from public roles
--    All submissions must route through the Edge Function,
--    which authenticates via SERVICE_ROLE_KEY and enforces
--    CAPTCHA + AI-detection before inserting.
-- ============================================================
REVOKE INSERT ON public.survey_responses FROM anon, authenticated;
