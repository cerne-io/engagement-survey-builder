-- Explicitly revoke insert on sensitive columns and ensure correct column-level privileges for survey responses
-- Also ensures the before insert trigger is correctly in place and active

-- 1. Explicitly revoke table-level INSERT from anon and authenticated first
REVOKE INSERT ON public.survey_responses FROM anon, authenticated;

-- 2. Explicitly revoke column-level INSERT on sensitive columns (owner id and title snapshot)
REVOKE INSERT (survey_owner_id, survey_title_snapshot) ON public.survey_responses FROM anon, authenticated;

-- 3. Grant column-level INSERT permissions to only the safe, client-writable columns
GRANT INSERT (survey_id, public_slug, questions_snapshot, answers)
  ON public.survey_responses TO anon, authenticated;

-- 4. Re-create / ensure trigger function is security definer and overrides both fields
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
BEGIN
  SELECT user_id, public_slug, is_published, COALESCE(published_title, title)
    INTO s_user_id, s_slug, s_published, s_title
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

  NEW.survey_owner_id := s_user_id;
  NEW.survey_title_snapshot := s_title;
  RETURN NEW;
END;
$$;

-- 5. Revoke direct execute on trigger function
REVOKE EXECUTE ON FUNCTION public.set_survey_response_owner() FROM PUBLIC, anon, authenticated;

-- 6. Ensure trigger is attached BEFORE INSERT
DROP TRIGGER IF EXISTS set_survey_response_owner_trg ON public.survey_responses;
CREATE TRIGGER set_survey_response_owner_trg
BEFORE INSERT ON public.survey_responses
FOR EACH ROW
EXECUTE FUNCTION public.set_survey_response_owner();
