ALTER TABLE public.surveys
  ADD COLUMN is_published boolean NOT NULL DEFAULT false,
  ADD COLUMN public_slug text UNIQUE,
  ADD COLUMN published_at timestamptz,
  ADD COLUMN published_title text,
  ADD COLUMN published_questions jsonb;

CREATE INDEX IF NOT EXISTS surveys_public_slug_idx ON public.surveys (public_slug);

CREATE POLICY "anyone reads published surveys"
  ON public.surveys
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true AND public_slug IS NOT NULL);