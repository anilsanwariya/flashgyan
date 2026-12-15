-- RAS Mains answer writing (phase 1, part 2, after 20261231100000_answer_writing_plans):
-- daily questions the admin posts to plans, and the answer copies students send.
-- Every copy has a code (AW-001001…) printed on each page, so a copy checked in
-- another app always comes back to the right place. Safe to run again. All
-- reads and writes go through server functions with the service role.

CREATE SEQUENCE IF NOT EXISTS public.aw_copy_code_seq START 1001;

-- Questions for a day (India time). plan_ids empty means every plan.
CREATE TABLE IF NOT EXISTS public.aw_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day date NOT NULL,
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  -- A photo or PDF of the question, in the aw-copies bucket.
  file_path text,
  file_type text,
  marks integer NOT NULL DEFAULT 10 CHECK (marks BETWEEN 1 AND 250),
  word_limit integer CHECK (word_limit IS NULL OR word_limit BETWEEN 10 AND 5000),
  plan_ids uuid[] NOT NULL DEFAULT '{}',
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_questions_day_idx ON public.aw_questions (day, position);

-- A student's answer copy: one daily question, or a full answer sheet from any
-- test series. A draft has a code and an upload link; it counts once submitted.
CREATE TABLE IF NOT EXISTS public.aw_copies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE
    DEFAULT ('AW-' || lpad(nextval('public.aw_copy_code_seq')::text, 6, '0')),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('daily', 'paper')),
  question_id uuid REFERENCES public.aw_questions(id) ON DELETE SET NULL,
  -- For a full answer sheet: the test series and paper, as the student wrote it.
  title text NOT NULL DEFAULT '',
  -- The plan it counts against.
  subscription_id uuid REFERENCES public.aw_subscriptions(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'checking', 'review', 'checked', 'rejected')),
  pages integer NOT NULL DEFAULT 0,
  answer_path text,
  checked_path text,
  marks numeric,
  max_marks numeric,
  feedback text NOT NULL DEFAULT '',
  submitted_at timestamptz,
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_copies_user_idx ON public.aw_copies (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS aw_copies_status_idx ON public.aw_copies (status, submitted_at);
-- One copy per daily question for each student.
CREATE UNIQUE INDEX IF NOT EXISTS aw_copies_daily_once
  ON public.aw_copies (user_id, question_id) WHERE kind = 'daily';

-- What happened to a copy, and who did it.
CREATE TABLE IF NOT EXISTS public.aw_copy_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id uuid NOT NULL REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  actor uuid,
  action text NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_copy_events_copy_idx ON public.aw_copy_events (copy_id, created_at);

-- A full answer sheet spends one paper credit, once per copy.
ALTER TABLE public.aw_credits ADD COLUMN IF NOT EXISTS copy_id uuid
  REFERENCES public.aw_copies(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS aw_credits_copy_once
  ON public.aw_credits (copy_id) WHERE copy_id IS NOT NULL;

ALTER TABLE public.aw_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_copies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_copy_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_questions, public.aw_copies, public.aw_copy_events
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_questions, public.aw_copies, public.aw_copy_events TO service_role;
REVOKE ALL ON SEQUENCE public.aw_copy_code_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.aw_copy_code_seq TO service_role;

-- Copies and question files: private, no policies, so only the server (and the
-- short-lived signed links it hands out) can read or write them.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('aw-copies', 'aw-copies', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
