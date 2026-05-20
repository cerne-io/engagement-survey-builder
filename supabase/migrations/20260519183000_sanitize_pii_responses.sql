-- Helper function to recursively sanitize all string values within JSONB data for PII (SSN, credit cards, emails, phone numbers)
CREATE OR REPLACE FUNCTION public.sanitize_pii_jsonb(val jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type text;
  v_key text;
  v_val jsonb;
  v_arr_item jsonb;
  v_res jsonb;
BEGIN
  IF val IS NULL THEN
    RETURN NULL;
  END IF;
  
  v_type := jsonb_typeof(val);
  
  IF v_type = 'string' THEN
    DECLARE
      s text;
    BEGIN
      s := jsonb_build_array(val)->>0;
      IF s IS NOT NULL AND s <> '' THEN
        -- Redact SSN pattern: XXX-XX-XXXX
        s := regexp_replace(s, '\\y\\d{3}-\\d{2}-\\d{4}\\y', '[REDACTED SSN]', 'g');
        
        -- Redact Credit Card pattern (15-digit Amex or 16-digit cards with optional spacing)
        s := regexp_replace(s, '\\y(?:\\d{4}[- ]?){3}\\d{4}\\y|\\y\\d{4}[- ]?\\d{6}[- ]?\\d{5}\\y', '[REDACTED CARD]', 'g');
        
        -- Redact Email pattern
        s := regexp_replace(s, '\\y[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}\\y', '[REDACTED EMAIL]', 'g');
        
        -- Redact Phone pattern
        s := regexp_replace(s, '\\y(?:\\+?\\d{1,3}[- .]?)?\\(?\\d{3}\\)?[- .]?\\d{3}[- .]?\\d{4}\\y', '[REDACTED PHONE]', 'g');
      END IF;
      RETURN to_jsonb(s);
    END;
  ELSIF v_type = 'object' THEN
    v_res := '{}'::jsonb;
    FOR v_key, v_val IN SELECT * FROM jsonb_each(val)
    LOOP
      v_res := jsonb_set(v_res, array[v_key], public.sanitize_pii_jsonb(v_val));
    END LOOP;
    RETURN v_res;
  ELSIF v_type = 'array' THEN
    v_res := '[]'::jsonb;
    FOR v_arr_item IN SELECT * FROM jsonb_array_elements(val)
    LOOP
      v_res := v_res || jsonb_build_array(public.sanitize_pii_jsonb(v_arr_item));
    END LOOP;
    RETURN v_res;
  ELSE
    -- number, boolean, null
    RETURN val;
  END IF;
END;
$$;

-- Redefine set_survey_response_owner trigger function to include server-side PII sanitization for free-text inputs
CREATE OR REPLACE FUNCTION public.set_survey_response_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s_user_id uuid;
  s_slug text;
  s_published boolean;
  s_title text;
  s_published_questions jsonb;
  v_ip text;
  v_recent_count integer;

  -- Sanitization variables
  q_item jsonb;
  q_id text;
  q_type text;
  q_val jsonb;
  v_sanitized_answers jsonb;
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
    -- Retrieve real client IP forwarded by Supabase API gateway
    v_ip := current_setting('request.headers', true)::json->>'x-forwarded-for';
    IF v_ip IS NOT NULL AND v_ip <> '' THEN
      -- Handle multiple IPs in header by taking the first one
      v_ip := split_part(v_ip, ',', 1);
    ELSE
      v_ip := '0.0.0.0';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_ip := '0.0.0.0';
  END;

  -- 2. Execute rate limiting if IP is identified
  IF v_ip IS NOT NULL AND v_ip <> '' THEN
    -- Prune old rate limit entries (entries older than 1 hour)
    DELETE FROM public.response_rate_limits
    WHERE submitted_at < now() - interval '1 hour';

    -- Count submissions from this IP for this survey in the last 1 minute
    SELECT count(*)
      INTO v_recent_count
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

    -- Log this submission
    INSERT INTO public.response_rate_limits (ip_address, survey_id)
    VALUES (v_ip, NEW.survey_id);
  END IF;

  -- 3. Retrieve user_id, public_slug, is_published, title snapshot, and published_questions from surveys
  SELECT user_id, public_slug, is_published, COALESCE(published_title, title), published_questions
    INTO s_user_id, s_slug, s_published, s_title, s_published_questions
  FROM public.surveys
  WHERE id = NEW.survey_id;

  -- Replace distinct validation errors with a unified generic exception
  IF s_user_id IS NULL OR NOT s_published OR s_slug IS DISTINCT FROM NEW.public_slug THEN
    RAISE EXCEPTION 'Invalid survey submission or survey unavailable';
  END IF;

  -- 4. Populate the snapshots and owner ID server-side
  NEW.survey_owner_id := s_user_id;
  NEW.survey_title_snapshot := s_title;
  NEW.questions_snapshot := COALESCE(s_published_questions, '[]'::jsonb);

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
  
  RETURN NEW;
END;
$$;
