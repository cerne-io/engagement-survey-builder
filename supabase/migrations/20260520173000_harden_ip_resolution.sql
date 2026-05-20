-- Harden IP resolution for rate limiting by preferring the Cloudflare-injected
-- cf-connecting-ip header over x-forwarded-for.
--
-- Rationale:
--   - inet_client_addr() returns the internal Supabase/PostgREST proxy IP,
--     causing all users to share one rate-limit bucket (platform-wide DoS risk).
--   - x-forwarded-for is the correct approach for Supabase, but a client can
--     inject a fake IP in that header if the upstream proxy does not strip it.
--   - cf-connecting-ip is set exclusively by Cloudflare and CANNOT be spoofed:
--     Cloudflare strips any client-supplied cf-connecting-ip before adding the
--     verified real client IP. This makes it the most trustworthy source
--     available in a Cloudflare-fronted deployment like Supabase.
--   - x-forwarded-for is retained as a fallback for non-Cloudflare environments
--     (e.g., local dev, staging behind a different proxy).
--
-- The IP is HMAC-SHA256-hashed with a secret key stored in Supabase Vault before
-- storage to preserve user privacy and prevent raw IP tracking in the rate-limit
-- log table. Using a keyed HMAC (vs. MD5 with a known salt) prevents brute-force
-- reversal of the low-entropy IPv4 space.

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
  v_key text;
  v_hmac_key text;

  -- Sanitization & validation variables
  q_item jsonb;
  q_id text;
  q_type text;
  q_val jsonb;
  v_sanitized_answers jsonb;
  v_slider_item jsonb;
BEGIN
  -- 0. Check payload size of answers (Max 512KB)
  IF octet_length(NEW.answers::text) > 524288 THEN
    RAISE EXCEPTION 'Payload size limit exceeded'
      USING ERRCODE = '22001',
            DETAIL = 'The submitted answers exceed the maximum size limit of 512KB.',
            HINT = 'Please reduce the response size.';
  END IF;

  -- 1. Extract and anonymize client IP
  --    Priority order:
  --      a) cf-connecting-ip  — set by Cloudflare; clients cannot inject this
  --      b) x-forwarded-for   — first entry in chain (original client IP);
  --                             used as fallback in non-Cloudflare environments
  --      c) 0.0.0.0           — safe sentinel when no IP can be determined
  BEGIN
    v_ip := trim(current_setting('request.headers', true)::json->>'cf-connecting-ip');

    IF v_ip IS NULL OR v_ip = '' THEN
      -- Fallback: parse first IP from x-forwarded-for chain
      v_ip := trim(
        split_part(
          current_setting('request.headers', true)::json->>'x-forwarded-for',
          ',', 1
        )
      );
    END IF;

    IF v_ip IS NULL OR v_ip = '' THEN
      v_ip := '0.0.0.0';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_ip := '0.0.0.0';
  END;

  -- Hash the IP using HMAC-SHA256 with a secret key from Vault.
  -- This prevents brute-force reversal of the low-entropy IPv4 space,
  -- since the attacker would need the secret key (never stored in any DB row)
  -- to reconstruct the original IP.
  SELECT secret INTO v_hmac_key FROM vault.decrypted_secrets WHERE name = 'ip_hash_secret' LIMIT 1;
  IF v_hmac_key IS NULL THEN
    RAISE EXCEPTION 'IP hashing key not found in Vault';
  END IF;
  v_ip := encode(extensions.hmac(v_ip || NEW.survey_id::text, v_hmac_key, 'sha256'), 'hex');

  -- 2. Execute rate limiting using a fixed-minute window to avoid exact traceable timestamps
  IF v_ip IS NOT NULL AND v_ip <> '' THEN
    -- Prune old rate limit entries (entries older than 1 hour)
    DELETE FROM public.response_rate_limits
    WHERE submitted_at < now() - interval '1 hour';

    -- Count submissions from this hashed IP for this survey in the current minute
    SELECT count(*)
      INTO v_recent_count
    FROM public.response_rate_limits
    WHERE ip_address = v_ip
      AND survey_id = NEW.survey_id
      AND submitted_at = date_trunc('minute', now());

    IF v_recent_count >= 5 THEN
      RAISE EXCEPTION 'Rate limit exceeded. Please wait 1 minute before submitting again.'
        USING ERRCODE = '22000',
              DETAIL = 'Maximum 5 submissions per minute per IP address.',
              HINT = 'Please try again shortly.';
    END IF;

    -- Log this submission with a truncated timestamp (no exact seconds)
    INSERT INTO public.response_rate_limits (ip_address, survey_id, submitted_at)
    VALUES (v_ip, NEW.survey_id, date_trunc('minute', now()));
  END IF;

  -- 3. Retrieve user_id, public_slug, is_published, title snapshot, and published_questions from surveys
  SELECT user_id, public_slug, is_published, COALESCE(published_title, title), published_questions
    INTO s_user_id, s_slug, s_published, s_title, s_published_questions
  FROM public.surveys
  WHERE id = NEW.survey_id;

  -- Unified error to prevent survey enumeration via distinct error messages
  IF s_user_id IS NULL OR NOT s_published OR s_slug IS DISTINCT FROM NEW.public_slug THEN
    RAISE EXCEPTION 'Invalid survey submission or survey unavailable';
  END IF;

  -- 4. Populate the snapshots and owner ID server-side
  NEW.survey_owner_id := s_user_id;
  NEW.survey_title_snapshot := s_title;
  NEW.questions_snapshot := COALESCE(s_published_questions, '[]'::jsonb);

  -- 4.5 Validate required questions
  IF NEW.answers IS NULL OR jsonb_typeof(NEW.answers) <> 'object' THEN
    -- If answers payload is missing or invalid, fail if any question is required
    FOR q_item IN SELECT * FROM jsonb_array_elements(NEW.questions_snapshot)
    LOOP
      IF (q_item->>'required')::boolean = true AND NOT (q_item->>'type' IN ('section-heading', 'description', 'page-break', 'separator', 'spacer')) THEN
        RAISE EXCEPTION 'Missing required answers payload' USING ERRCODE = '23502';
      END IF;
    END LOOP;
  ELSE
    FOR q_item IN SELECT * FROM jsonb_array_elements(NEW.questions_snapshot)
    LOOP
      q_id := q_item->>'id';
      q_type := q_item->>'type';
      IF (q_item->>'required')::boolean = true AND NOT (q_type IN ('section-heading', 'description', 'page-break', 'separator', 'spacer')) THEN
        -- Check if answer key is missing, or is JSON null
        IF NOT (NEW.answers ? q_id) OR (NEW.answers->q_id) IS NULL OR jsonb_typeof(NEW.answers->q_id) = 'null' THEN
          RAISE EXCEPTION 'Missing required answer for question %', q_id USING ERRCODE = '23502';
        END IF;

        -- Validate specific types to prevent sending empty/dummy data structures
        IF q_type = 'slider-rating' THEN
          IF jsonb_typeof(NEW.answers->q_id) <> 'object' THEN
            RAISE EXCEPTION 'Invalid answer format for question %', q_id USING ERRCODE = '22023';
          END IF;
          -- Check every item in configuration is rated
          FOR v_slider_item IN SELECT * FROM jsonb_array_elements(COALESCE(q_item->'sliderRatingConfig'->'items', '[]'::jsonb))
          LOOP
            IF NOT (NEW.answers->q_id ? (v_slider_item->>'id')) OR jsonb_typeof(NEW.answers->q_id->(v_slider_item->>'id')) <> 'number' THEN
              RAISE EXCEPTION 'Missing rating for item % in question %', v_slider_item->>'id', q_id USING ERRCODE = '23502';
            END IF;
          END LOOP;
        ELSIF jsonb_typeof(NEW.answers->q_id) = 'string' THEN
          IF trim(NEW.answers->>q_id) = '' THEN
            RAISE EXCEPTION 'Missing required answer for question %', q_id USING ERRCODE = '23502';
          END IF;
        ELSIF jsonb_typeof(NEW.answers->q_id) = 'array' THEN
          IF jsonb_array_length(NEW.answers->q_id) = 0 THEN
            RAISE EXCEPTION 'Missing required answer for question %', q_id USING ERRCODE = '23502';
          END IF;
        ELSIF jsonb_typeof(NEW.answers->q_id) = 'object' THEN
          -- Check for empty objects (e.g. unplaced triangle positions or image marker lists)
          IF (SELECT count(*) FROM jsonb_object_keys(NEW.answers->q_id)) = 0 THEN
            RAISE EXCEPTION 'Missing required answer for question %', q_id USING ERRCODE = '23502';
          END IF;
        END IF;
      END IF;
    END LOOP;
  END IF;

  -- 5. Perform server-side sanitization of PII in answers and drop unauthorized/injected keys
  IF NEW.answers IS NOT NULL AND jsonb_typeof(NEW.answers) = 'object' THEN
    v_sanitized_answers := '{}'::jsonb;
    FOR q_id, q_val IN SELECT * FROM jsonb_each(NEW.answers)
    LOOP
      -- Drop injected keys by verifying against the questions_snapshot
      IF EXISTS (
        SELECT 1 
        FROM jsonb_array_elements(NEW.questions_snapshot) AS elem 
        WHERE elem->>'id' = q_id
      ) THEN
        v_sanitized_answers := jsonb_set(
          v_sanitized_answers, 
          array[q_id], 
          public.sanitize_pii_jsonb(q_val)
        );
      END IF;
    END LOOP;
    NEW.answers := v_sanitized_answers;
  ELSE
    -- Default to empty object to prevent validation bypass
    NEW.answers := '{}'::jsonb;
  END IF;
  
  -- 6. Encrypt the sanitized answers using Vault + pgcrypto
  -- Using explicit extensions. prefix to ensure pgcrypto is resolved correctly in SECURITY DEFINER context
  SELECT secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'survey_encryption_key' LIMIT 1;
  IF v_key IS NULL THEN RAISE EXCEPTION 'Encryption key not found in Vault'; END IF;

  NEW.encrypted_answers := extensions.pgp_sym_encrypt(NEW.answers::text, v_key);

  -- Clear the plaintext answers before inserting
  NEW.answers := '{}'::jsonb;

  RETURN NEW;
END;
$$;
