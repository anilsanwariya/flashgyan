-- RAS Mains answer writing (phase 1, part 3, after 20261231110000_answer_writing_copies):
-- evaluators and mentors who check copies, who has which copy, and what each
-- checker has earned. Safe to run again. Server functions only (service role).

-- Checking staff. A mentor can do all an evaluator does, and approves checking.
-- Pay is per copy checked, set per person.
CREATE TABLE IF NOT EXISTS public.aw_staff (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('evaluator', 'mentor')),
  name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  rate_daily_paise integer NOT NULL DEFAULT 0 CHECK (rate_daily_paise >= 0),
  rate_paper_paise integer NOT NULL DEFAULT 0 CHECK (rate_paper_paise >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Who is checking a copy, until when (a taken copy goes back to the queue if
-- the lock runs out), and the mentor's review.
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS evaluator_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS locked_until timestamptz;
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS taken_at timestamptz;
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS review_note text NOT NULL DEFAULT '';
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS sent_back integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS aw_copies_evaluator_idx ON public.aw_copies (evaluator_id, status);

-- Earned when a mentor approves a copy: one row per copy.
CREATE TABLE IF NOT EXISTS public.aw_earnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  copy_id uuid NOT NULL UNIQUE REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  -- Set when the admin pays it out.
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_earnings_staff_idx ON public.aw_earnings (staff_id, created_at DESC);

ALTER TABLE public.aw_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_earnings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_staff, public.aw_earnings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_staff, public.aw_earnings TO service_role;
