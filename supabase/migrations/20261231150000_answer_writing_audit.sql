-- RAS Mains answer writing (after 20261231140000_answer_writing_precheck): the
-- AI audit of a checked copy, kept so the mentor (and later the admin) sees it.
-- Safe to run again. Server functions only (service role), like the rest of aw_copies.
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS ai_audit jsonb;
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS ai_audit_at timestamptz;
