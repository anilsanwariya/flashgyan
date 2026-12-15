-- RAS Mains answer writing (after 20261231130000_answer_writing_calls): the AI
-- pre-check of a copy, kept so the evaluator and the mentor see it again.
-- Safe to run again. Server functions only (service role), like the rest of aw_copies.
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS ai_precheck jsonb;
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS ai_precheck_at timestamptz;
