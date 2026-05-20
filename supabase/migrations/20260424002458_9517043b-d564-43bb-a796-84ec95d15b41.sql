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
        AND s.user_id = survey_responses.survey_owner_id
        AND s.public_slug = survey_responses.public_slug
    )
  );