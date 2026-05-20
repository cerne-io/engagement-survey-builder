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
        s := regexp_replace(s, '\b\d{3}-\d{2}-\d{4}\b', '[REDACTED SSN]', 'g');
        
        -- Redact Credit Card pattern (15-digit Amex or 16-digit cards with optional spacing)
        s := regexp_replace(s, '\b(?:\d{4}[- ]?){3}\d{4}\b|\b\d{4}[- ]?\d{6}[- ]?\d{5}\b', '[REDACTED CARD]', 'g');
        
        -- Redact Email pattern
        s := regexp_replace(s, '\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b', '[REDACTED EMAIL]', 'g');
        
        -- Redact Phone pattern
        s := regexp_replace(s, '\b(?:\+?\d{1,3}[- .]?)?\(?\d{3}\)?[- .]?\d{3}[- .]?\d{4}\b', '[REDACTED PHONE]', 'g');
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

-- Redefine set_survey_response_owner trigger function to include server-side validation of required questions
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

  -- Hash the IP with survey ID to prevent IP tracking
  v_ip := md5(v_ip || NEW.survey_id::text);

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

  IF s_user_id IS NULL THEN
    RAISE EXCEPTION 'Survey not found';
  END IF;
  IF NOT s_published THEN
    RAISE EXCEPTION 'Survey is not published';
  END IF;
  IF s_slug IS DISTINCT FROM NEW.public_slug THEN
    RAISE EXCEPTION 'Public slug mismatch';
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
  
  RETURN NEW;
END;
$$;
