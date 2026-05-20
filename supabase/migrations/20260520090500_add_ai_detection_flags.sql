-- Add AI Detection Telemetry Columns to survey_responses
ALTER TABLE public.survey_responses 
ADD COLUMN IF NOT EXISTS ai_confidence_score FLOAT NULL,
ADD COLUMN IF NOT EXISTS is_flagged_assisted BOOLEAN NOT NULL DEFAULT false;

-- Add a comment explaining the purpose
COMMENT ON COLUMN public.survey_responses.ai_confidence_score IS 'A confidence score (e.g. 0.0 to 1.0) calculated from UI telemetry and third-party AI detectors indicating likelihood of AI assistance. Null means un-evaluated.';
COMMENT ON COLUMN public.survey_responses.is_flagged_assisted IS 'A boolean flag set based on the ai_confidence_score and telemetry heuristics to quickly segment potentially AI-generated narratives.';
