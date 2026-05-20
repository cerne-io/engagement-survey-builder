-- 1. Enable standard postgres extensions for Vault and crypto
CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA vault;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 2. Create a secure encryption key in Supabase Vault
-- We generate 32 bytes of random data and store it encoded in base64
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'survey_encryption_key') THEN
    PERFORM vault.create_secret(
      encode(gen_random_bytes(32), 'base64'),
      'survey_encryption_key',
      'Key used to encrypt survey response answers'
    );
  END IF;
END $$;

-- 3. Add the encrypted column to the table
ALTER TABLE public.survey_responses
ADD COLUMN IF NOT EXISTS encrypted_answers bytea;

-- 4. Update the trigger function to encrypt the answers
-- Note: extensions. prefix is required for pgcrypto functions when using SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.set_survey_response_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  s_user_id uuid;
  s_slug text;
  s_published boolean;
  s_title text;
  s_published_questions jsonb;
  v_ip text;
  v_recent_count integer;
  q_id text;
  q_val jsonb;
  v_sanitized_answers jsonb;
  v_key text;
BEGIN
  -- 0. Check payload size of answers (Max 512KB)
  IF octet_length(NEW.answers::text) > 524288 THEN
    RAISE EXCEPTION 'Payload size limit exceeded'
      USING ERRCODE = '22001',
            DETAIL = 'The submitted answers exceed the maximum size limit of 512KB.',
            HINT = 'Please reduce the response size.';
  END IF;

  -- 1. Extract client IP using x-forwarded-for header
  BEGIN
    v_ip := current_setting('request.headers', true)::json->>'x-forwarded-for';
    IF v_ip IS NOT NULL AND v_ip <> '' THEN
      v_ip := split_part(v_ip, ',', 1);
    ELSE
      v_ip := '0.0.0.0';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_ip := '0.0.0.0';
  END;

  -- 2. Execute rate limiting if IP is identified
  IF v_ip IS NOT NULL AND v_ip <> '' THEN
    DELETE FROM public.response_rate_limits
    WHERE submitted_at < now() - interval '1 hour';

    SELECT count(*) INTO v_recent_count
    FROM public.response_rate_limits
    WHERE ip_address = v_ip
      AND survey_id = NEW.survey_id
      AND submitted_at > now() - interval '1 minute';

    IF v_recent_count >= 5 THEN
      RAISE EXCEPTION 'Rate limit exceeded. Please wait 1 minute before submitting again.'
        USING ERRCODE = '22000',
              DETAIL = 'Maximum 5 submissions per minute per IP address.',
              HINT = 'Please try again shortly.';
    END IF;

    INSERT INTO public.response_rate_limits (ip_address, survey_id)
    VALUES (v_ip, NEW.survey_id);
  END IF;

  -- 3. Retrieve user_id, public_slug, is_published, title snapshot, and published_questions from surveys
  SELECT user_id, public_slug, is_published, COALESCE(published_title, title), published_questions
    INTO s_user_id, s_slug, s_published, s_title, s_published_questions
  FROM public.surveys
  WHERE id = NEW.survey_id;

  IF s_user_id IS NULL THEN RAISE EXCEPTION 'Survey not found'; END IF;
  IF NOT s_published THEN RAISE EXCEPTION 'Survey is not published'; END IF;
  IF s_slug IS DISTINCT FROM NEW.public_slug THEN RAISE EXCEPTION 'Public slug mismatch'; END IF;

  -- 4. Populate the snapshots and owner ID server-side
  NEW.survey_owner_id := s_user_id;
  NEW.survey_title_snapshot := s_title;
  NEW.questions_snapshot := COALESCE(s_published_questions, '[]'::jsonb);

  -- 5. Perform server-side sanitization of PII in answers and drop unauthorized/injected keys
  IF NEW.answers IS NOT NULL AND jsonb_typeof(NEW.answers) = 'object' THEN
    v_sanitized_answers := '{}'::jsonb;
    FOR q_id, q_val IN SELECT * FROM jsonb_each(NEW.answers)
    LOOP
      IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(NEW.questions_snapshot) AS elem
        WHERE elem->>'id' = q_id
      ) THEN
        v_sanitized_answers := jsonb_set(v_sanitized_answers, array[q_id], public.sanitize_pii_jsonb(q_val));
      END IF;
    END LOOP;
  ELSE
    v_sanitized_answers := '{}'::jsonb;
  END IF;

  -- 6. Encrypt the sanitized answers using Vault + pgcrypto
  -- Using explicit extensions. prefix to ensure pgcrypto is resolved correctly in SECURITY DEFINER context
  SELECT secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'survey_encryption_key' LIMIT 1;
  IF v_key IS NULL THEN RAISE EXCEPTION 'Encryption key not found in Vault'; END IF;

  NEW.encrypted_answers := extensions.pgp_sym_encrypt(v_sanitized_answers::text, v_key);

  -- Clear the plaintext answers before inserting
  NEW.answers := '{}'::jsonb;

  RETURN NEW;
END;
$$;

-- 5. Drop existing RPC if present (allows changing return type)
DROP FUNCTION IF EXISTS public.get_decrypted_responses(uuid);
DROP FUNCTION IF EXISTS public.get_decrypted_responses(uuid, integer);

-- 6. Create an RPC to securely retrieve and decrypt responses for the owner
-- Using explicit extensions. prefix to ensure pgcrypto is resolved correctly in SECURITY DEFINER context
CREATE OR REPLACE FUNCTION public.get_decrypted_responses(p_survey_id uuid, p_limit integer DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  questions_snapshot jsonb,
  answers jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_key text;
BEGIN
  -- Verify the user owns the survey
  IF NOT EXISTS (SELECT 1 FROM public.surveys s WHERE s.id = p_survey_id AND s.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized to view these responses';
  END IF;

  SELECT secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'survey_encryption_key' LIMIT 1;

  RETURN QUERY
  SELECT
    r.id,
    r.questions_snapshot,
    COALESCE(
      CASE
        WHEN r.encrypted_answers IS NOT NULL THEN (extensions.pgp_sym_decrypt(r.encrypted_answers, v_key))::jsonb
        ELSE r.answers
      END,
      r.answers -- Fallback to plaintext for older, unencrypted responses
    ) AS answers
  FROM public.survey_responses r
  WHERE r.survey_id = p_survey_id
  ORDER BY r.id ASC
  LIMIT p_limit;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.get_decrypted_responses(uuid, integer) TO authenticated, anon;

-- Reload the PostgREST schema cache
NOTIFY pgrst, 'reload schema';
