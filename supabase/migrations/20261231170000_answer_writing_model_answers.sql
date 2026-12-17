-- RAS Mains answer writing (after 20261231160000_answer_writing_test_series): a
-- model answer for each daily question, typed and/or a photo or PDF in the
-- private aw-copies bucket (questions/…). Students see it once they've sent
-- their answer or the question's day has ended; evaluators see it while checking.
-- Safe to run again. Server functions only (service role), like the rest of aw_questions.
ALTER TABLE public.aw_questions ADD COLUMN IF NOT EXISTS model_answer text NOT NULL DEFAULT '';
ALTER TABLE public.aw_questions ADD COLUMN IF NOT EXISTS model_path text;
ALTER TABLE public.aw_questions ADD COLUMN IF NOT EXISTS model_type text;

ALTER TABLE public.aw_questions DROP CONSTRAINT IF EXISTS aw_questions_model_type_check;
ALTER TABLE public.aw_questions ADD CONSTRAINT aw_questions_model_type_check
  CHECK (model_type IS NULL OR model_type IN ('pdf', 'image'));
