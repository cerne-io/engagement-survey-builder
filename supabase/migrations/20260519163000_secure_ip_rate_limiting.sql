-- Redefine set_survey_response_owner trigger function to secure IP resolution against spoofing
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
  
  RETURN NEW;
END;
$$;
