-- Update the survey_responses insert policy to query the public.published_surveys view
-- instead of the public.surveys base table. Since RLS is enabled on the surveys base table
-- and public read access is revoked/restricted, querying public.surveys in the INSERT policy
-- causes RLS violations for public (anon/authenticated) respondents.

DROP POLICY IF EXISTS "anyone submits to published surveys" ON public.survey_responses;

CREATE POLICY "anyone submits to published surveys"
ON public.survey_responses
FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.published_surveys s
    WHERE s.id = survey_responses.survey_id
      AND s.public_slug = survey_responses.public_slug
  )
);
