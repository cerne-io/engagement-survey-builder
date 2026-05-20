CREATE TABLE public.survey_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  survey_id uuid NOT NULL REFERENCES public.surveys(id) ON DELETE CASCADE,
  survey_owner_id uuid NOT NULL,
  public_slug text NOT NULL,
  survey_title_snapshot text NOT NULL,
  questions_snapshot jsonb NOT NULL,
  answers jsonb NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  user_agent text NULL
);

ALTER TABLE public.survey_responses ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_survey_responses_survey_submitted
  ON public.survey_responses (survey_id, submitted_at DESC);

CREATE POLICY "anyone submits to published surveys"
  ON public.survey_responses
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.surveys s
      WHERE s.id = survey_id
        AND s.is_published = true
        AND s.user_id = survey_owner_id
        AND s.public_slug = public_slug
    )
  );

CREATE POLICY "owners read responses"
  ON public.survey_responses
  FOR SELECT
  TO authenticated
  USING (auth.uid() = survey_owner_id);

CREATE POLICY "owners update responses"
  ON public.survey_responses
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = survey_owner_id)
  WITH CHECK (auth.uid() = survey_owner_id);

CREATE POLICY "owners delete responses"
  ON public.survey_responses
  FOR DELETE
  TO authenticated
  USING (auth.uid() = survey_owner_id);