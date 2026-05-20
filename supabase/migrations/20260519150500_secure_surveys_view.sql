-- 1. Create the public view for published surveys (only safe columns)
CREATE OR REPLACE VIEW public.published_surveys AS
SELECT 
  id,
  public_slug,
  published_title,
  published_questions,
  is_published,
  published_at
FROM public.surveys
WHERE is_published = true AND public_slug IS NOT NULL;

-- 2. Grant SELECT permissions on the view to anon and authenticated
GRANT SELECT ON public.published_surveys TO anon, authenticated;

-- 3. Drop the old policy allowing anyone to read all columns from the base table
DROP POLICY IF EXISTS "anyone reads published surveys" ON public.surveys;
