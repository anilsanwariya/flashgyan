-- RAS Mains answer writing: FlashGyan's own test series (after
-- 20261231150000_answer_writing_audit). Safe to run again. All reads and
-- writes go through server functions with the service role.
--
-- A series is sold on its own: its price, validity, sale state and AI audit
-- live on a hidden aw_plans row (plan_id), so buying, the Razorpay webhook,
-- sales, refunds and "give a plan" work exactly as for plans.

CREATE TABLE IF NOT EXISTS public.aw_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  plan_id uuid NOT NULL UNIQUE REFERENCES public.aw_plans(id) ON DELETE RESTRICT,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- A test: its paper opens at a time and answer sheets are due by a deadline.
-- The model answer and discussion link show to buyers after the deadline.
CREATE TABLE IF NOT EXISTS public.aw_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_id uuid NOT NULL REFERENCES public.aw_series(id) ON DELETE CASCADE,
  title text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  -- PDFs in the private aw-copies bucket (tests/…).
  paper_path text,
  model_answer_path text,
  discussion_url text,
  max_marks integer NOT NULL DEFAULT 200 CHECK (max_marks BETWEEN 1 AND 1000),
  opens_at timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aw_tests_due_after_open CHECK (due_at > opens_at)
);
CREATE INDEX IF NOT EXISTS aw_tests_series_idx ON public.aw_tests (series_id, opens_at);

-- Answer sheets for a test are copies of kind 'test', one per student and test.
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS test_id uuid
  REFERENCES public.aw_tests(id) ON DELETE SET NULL;
ALTER TABLE public.aw_copies DROP CONSTRAINT IF EXISTS aw_copies_kind_check;
ALTER TABLE public.aw_copies ADD CONSTRAINT aw_copies_kind_check
  CHECK (kind IN ('daily', 'paper', 'test'));
CREATE UNIQUE INDEX IF NOT EXISTS aw_copies_test_once
  ON public.aw_copies (user_id, test_id) WHERE kind = 'test';
CREATE INDEX IF NOT EXISTS aw_copies_test_idx
  ON public.aw_copies (test_id, status) WHERE test_id IS NOT NULL;

ALTER TABLE public.aw_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_tests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_series, public.aw_tests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_series, public.aw_tests TO service_role;
