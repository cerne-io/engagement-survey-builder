-- Harden survey response inserts: trigger fills survey_title_snapshot too,
-- and clients can only INSERT non-sensitive columns.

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

REVOKE EXECUTE ON FUNCTION public.set_survey_response_owner() FROM PUBLIC, anon, authenticated;

REVOKE INSERT ON public.survey_responses FROM anon, authenticated;
GRANT INSERT (survey_id, public_slug, questions_snapshot, answers)
  ON public.survey_responses TO anon, authenticated;
