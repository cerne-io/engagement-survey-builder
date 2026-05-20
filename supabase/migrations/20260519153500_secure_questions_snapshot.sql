-- 1. Revoke INSERT privilege on the entire table and then specific columns
REVOKE INSERT ON public.survey_responses FROM anon, authenticated;
REVOKE INSERT (survey_owner_id, survey_title_snapshot, questions_snapshot) ON public.survey_responses FROM anon, authenticated;

-- 2. Regrant INSERT permissions to ONLY the safe client-writable columns (no snapshots, no owner_id)
GRANT INSERT (survey_id, public_slug, answers)
  ON public.survey_responses TO anon, authenticated;

-- 3. Re-create trigger function to fetch and populate questions_snapshot server-side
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
BEGIN
  -- Retrieve user_id, public_slug, is_published, title snapshot, and published_questions from surveys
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

  -- Populate the snapshots and owner ID server-side
  NEW.survey_owner_id := s_user_id;
  NEW.survey_title_snapshot := s_title;
  NEW.questions_snapshot := COALESCE(s_published_questions, '[]'::jsonb);
  
  RETURN NEW;
END;
$$;

-- 4. Re-grant/Ensure permissions and trigger binding
REVOKE EXECUTE ON FUNCTION public.set_survey_response_owner() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_survey_response_owner_trg ON public.survey_responses;
CREATE TRIGGER set_survey_response_owner_trg
BEFORE INSERT ON public.survey_responses
FOR EACH ROW
EXECUTE FUNCTION public.set_survey_response_owner();
