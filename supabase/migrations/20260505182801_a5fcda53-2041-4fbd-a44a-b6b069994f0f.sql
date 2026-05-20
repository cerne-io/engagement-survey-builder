
-- 1. Trigger function to populate survey_owner_id from surveys.user_id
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
BEGIN
  SELECT user_id, public_slug, is_published
    INTO s_user_id, s_slug, s_published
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
  RETURN NEW;
END;
$$;

-- Lock down the function so it can't be invoked as an RPC
REVOKE EXECUTE ON FUNCTION public.set_survey_response_owner() FROM PUBLIC, anon, authenticated;

-- 2. BEFORE INSERT trigger
DROP TRIGGER IF EXISTS set_survey_response_owner_trg ON public.survey_responses;
CREATE TRIGGER set_survey_response_owner_trg
BEFORE INSERT ON public.survey_responses
FOR EACH ROW
EXECUTE FUNCTION public.set_survey_response_owner();

-- 3. Replace insert policy so client no longer needs to supply survey_owner_id
DROP POLICY IF EXISTS "anyone submits to published surveys" ON public.survey_responses;
CREATE POLICY "anyone submits to published surveys"
ON public.survey_responses
FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.surveys s
    WHERE s.id = survey_responses.survey_id
      AND s.is_published = true
      AND s.public_slug = survey_responses.public_slug
  )
);

-- 4. Restrict anon column access on surveys: row predicate stays via RLS,
-- but anon can only read non-sensitive columns (no user_id, no draft fields).
REVOKE SELECT ON public.surveys FROM anon;
GRANT SELECT (id, public_slug, published_title, published_questions, is_published, published_at)
  ON public.surveys TO anon;
