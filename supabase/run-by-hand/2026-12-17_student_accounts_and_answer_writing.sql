-- One file with every migration added since 2026-12-14, for Lovable's SQL editor.
-- It is a copy of these files in supabase/migrations, in order:
--   20261231090000_student_accounts.sql
--   20261231100000_answer_writing_plans.sql
--   20261231110000_answer_writing_copies.sql
--   20261231120000_answer_writing_staff.sql
--   20261231130000_answer_writing_calls.sql
--   20261231140000_answer_writing_precheck.sql
--   20261231150000_answer_writing_audit.sql
--   20261231160000_answer_writing_test_series.sql
--   20261231170000_answer_writing_model_answers.sql
--   20261231180000_answer_writing_telegram_copies.sql
--   20261231190000_answer_writing_invoices_coupons.sql
--   20261231200000_answer_writing_reevaluations.sql
--   20261231210000_answer_writing_subjects_chat_ratings.sql
--   20261231220000_answer_writing_reminders.sql
--   20261231230000_answer_writing_payouts.sql
--   20261231240000_answer_writing_late_alerts.sql
--   20261231250000_answer_writing_feedback.sql
--   20261231260000_answer_writing_renewal.sql
--
-- Paste the whole file into the SQL editor and run it once. It runs as one
-- transaction: if any statement fails, nothing is applied and you can run it
-- again after fixing the cause. Every part is safe to run again, so running it
-- twice, or after some parts were already run, does no harm.
--
-- The files in supabase/migrations stay the source of truth; this copy is only
-- for running them by hand in one go.

BEGIN;

-- ============================================================
-- 20261231090000_student_accounts.sql
-- ============================================================

-- Student accounts: a Telegram profile can belong to one website account
-- (Supabase Auth user), so the mini app signs that student in automatically.
-- Linking happens only through the server (service role); students never
-- write this column themselves. Safe to run again.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_id_key
  ON public.profiles (user_id) WHERE user_id IS NOT NULL;


-- ============================================================
-- 20261231100000_answer_writing_plans.sql
-- ============================================================

-- RAS Mains answer writing (phase 1, part 1, after 20261231090000_student_accounts): plans, purchases through
-- Razorpay, and each student's credits. Safe to run again. All reads and
-- writes go through server functions with the service role; the tables are
-- closed to the public and signed-in keys.

-- Plans the admin builds and sells.
CREATE TABLE IF NOT EXISTS public.aw_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  -- Price in paise, GST included.
  price_paise integer NOT NULL CHECK (price_paise >= 100),
  validity_days integer NOT NULL CHECK (validity_days BETWEEN 1 AND 730),
  -- Daily answer writing: answers a day (0 = none); unused ones expire daily.
  daily_answers integer NOT NULL DEFAULT 0 CHECK (daily_answers BETWEEN 0 AND 20),
  -- Full answer sheets checked, and mentorship calls, over the plan.
  paper_credits integer NOT NULL DEFAULT 0 CHECK (paper_credits BETWEEN 0 AND 500),
  call_credits integer NOT NULL DEFAULT 0 CHECK (call_credits BETWEEN 0 AND 100),
  -- SAATHI's pre-check for evaluators and audit for mentors.
  ai_precheck boolean NOT NULL DEFAULT true,
  ai_audit boolean NOT NULL DEFAULT true,
  on_sale boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- A student's purchase of a plan: pending until Razorpay confirms the
-- payment, then active from starts_at to ends_at.
CREATE TABLE IF NOT EXISTS public.aw_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.aw_plans(id) ON DELETE RESTRICT,
  -- The plan as bought (its name, price and parts), so later edits to the
  -- plan don't change what the student paid for.
  plan jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'expired', 'cancelled', 'refunded')),
  amount_paise integer NOT NULL,
  -- 'razorpay': bought on the site; 'admin': given by an admin (a sale made
  -- elsewhere, a free plan or a replacement). Refunds are made by hand in
  -- Razorpay, then marked here.
  source text NOT NULL DEFAULT 'razorpay' CHECK (source IN ('razorpay', 'admin')),
  note text NOT NULL DEFAULT '',
  razorpay_order_id text UNIQUE,
  razorpay_payment_id text UNIQUE,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_subscriptions_user_idx ON public.aw_subscriptions (user_id, status, ends_at);

-- Credits granted and used (full papers, calls): a ledger, so every balance
-- has its history.
CREATE TABLE IF NOT EXISTS public.aw_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.aw_subscriptions(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('paper', 'call')),
  delta integer NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_credits_user_idx ON public.aw_credits (user_id, kind);
-- A purchase grants each kind of credit once.
CREATE UNIQUE INDEX IF NOT EXISTS aw_credits_grant_once
  ON public.aw_credits (subscription_id, kind) WHERE reason = 'plan';

ALTER TABLE public.aw_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_credits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_plans, public.aw_subscriptions, public.aw_credits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_plans, public.aw_subscriptions, public.aw_credits TO service_role;

-- The homepage card, hidden like the other features (visibility only). It
-- starts hidden: the admin shows it once plans and Razorpay are ready.
ALTER TABLE public.home_settings
  ADD COLUMN IF NOT EXISTS hide_answer_writing boolean NOT NULL DEFAULT true;


-- ============================================================
-- 20261231110000_answer_writing_copies.sql
-- ============================================================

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


-- ============================================================
-- 20261231120000_answer_writing_staff.sql
-- ============================================================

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


-- ============================================================
-- 20261231130000_answer_writing_calls.sql
-- ============================================================

-- RAS Mains answer writing (phase 2, after 20261231120000_answer_writing_staff):
-- mentorship calls. A student asks for a call (one call credit), a mentor sets
-- the time with a meeting link or a phone call, and marks it done with notes.
-- Safe to run again. Server functions only (service role).

CREATE TABLE IF NOT EXISTS public.aw_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.aw_subscriptions(id) ON DELETE SET NULL,
  -- What the student wants to talk about, when suits them, and a number to call.
  topic text NOT NULL,
  preferred text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'scheduled', 'done', 'missed', 'cancelled')),
  mentor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  scheduled_at timestamptz,
  mode text CHECK (mode IN ('video', 'phone')),
  link text NOT NULL DEFAULT '',
  -- Notes for the student after the call; why it was cancelled.
  notes text NOT NULL DEFAULT '',
  cancel_reason text NOT NULL DEFAULT '',
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_calls_user_idx ON public.aw_calls (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS aw_calls_status_idx ON public.aw_calls (status, scheduled_at);

-- The call credit a call used: one per call (deleted when it is given back).
ALTER TABLE public.aw_credits ADD COLUMN IF NOT EXISTS call_id uuid
  REFERENCES public.aw_calls(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS aw_credits_call_once
  ON public.aw_credits (call_id) WHERE call_id IS NOT NULL;

-- Pay per call, and earnings for a call instead of a copy.
ALTER TABLE public.aw_staff ADD COLUMN IF NOT EXISTS rate_call_paise integer NOT NULL DEFAULT 0;
ALTER TABLE public.aw_earnings ALTER COLUMN copy_id DROP NOT NULL;
ALTER TABLE public.aw_earnings ADD COLUMN IF NOT EXISTS call_id uuid UNIQUE
  REFERENCES public.aw_calls(id) ON DELETE CASCADE;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'aw_earnings_one_item') THEN
    ALTER TABLE public.aw_earnings ADD CONSTRAINT aw_earnings_one_item
      CHECK ((copy_id IS NULL) <> (call_id IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'aw_staff_rate_call_check') THEN
    ALTER TABLE public.aw_staff ADD CONSTRAINT aw_staff_rate_call_check CHECK (rate_call_paise >= 0);
  END IF;
END $$;

ALTER TABLE public.aw_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_calls FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_calls TO service_role;


-- ============================================================
-- 20261231140000_answer_writing_precheck.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231130000_answer_writing_calls): the AI
-- pre-check of a copy, kept so the evaluator and the mentor see it again.
-- Safe to run again. Server functions only (service role), like the rest of aw_copies.
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS ai_precheck jsonb;
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS ai_precheck_at timestamptz;


-- ============================================================
-- 20261231150000_answer_writing_audit.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231140000_answer_writing_precheck): the
-- AI audit of a checked copy, kept so the mentor (and later the admin) sees it.
-- Safe to run again. Server functions only (service role), like the rest of aw_copies.
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS ai_audit jsonb;
ALTER TABLE public.aw_copies ADD COLUMN IF NOT EXISTS ai_audit_at timestamptz;


-- ============================================================
-- 20261231160000_answer_writing_test_series.sql
-- ============================================================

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


-- ============================================================
-- 20261231170000_answer_writing_model_answers.sql
-- ============================================================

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


-- ============================================================
-- 20261231180000_answer_writing_telegram_copies.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231170000_answer_writing_model_answers):
-- sending answer copies through the Telegram bot. A student's copy being
-- collected in the bot (what it's for and the pages so far); the website makes
-- and sends the copy when they tap Send. Rows older than an hour are dropped by
-- the bot. Safe to run again. Service role only (the bot and server functions).
CREATE TABLE IF NOT EXISTS public.bot_copy_sessions (
  chat_id bigint PRIMARY KEY,
  -- "title": waiting for a full answer sheet's name; "pages": collecting pages.
  step text NOT NULL DEFAULT 'pages' CHECK (step IN ('title', 'pages')),
  -- { kind: "daily", question_id } | { kind: "paper", title } | { kind: "test", test_id }
  target jsonb NOT NULL,
  label text NOT NULL DEFAULT '',
  -- [{ file_id, kind, message_id }]
  files jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bot_copy_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bot_copy_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.bot_copy_sessions TO service_role;

-- Adds a page to a chat's open copy in one step, so an album's photos (sent
-- at the same moment) are all kept. Returns the number of pages, -1 when no
-- copy is collecting pages, 0 when it is full. A page already added (Telegram
-- sending the same update twice) is not added again.
CREATE OR REPLACE FUNCTION public.bot_copy_add_file(p_chat_id bigint, p_file jsonb, p_max integer)
RETURNS integer
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  n integer;
BEGIN
  SELECT jsonb_array_length(files) INTO n
  FROM public.bot_copy_sessions
  WHERE chat_id = p_chat_id AND step = 'pages'
  FOR UPDATE;
  IF n IS NULL THEN
    RETURN -1;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bot_copy_sessions
    WHERE chat_id = p_chat_id
      AND files @> jsonb_build_array(jsonb_build_object('message_id', p_file->'message_id'))
  ) THEN
    RETURN n;
  END IF;
  IF n >= p_max THEN
    RETURN 0;
  END IF;
  UPDATE public.bot_copy_sessions
  SET files = files || jsonb_build_array(p_file), updated_at = now()
  WHERE chat_id = p_chat_id;
  RETURN n + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.bot_copy_add_file(bigint, jsonb, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bot_copy_add_file(bigint, jsonb, integer) TO service_role;


-- ============================================================
-- 20261231190000_answer_writing_invoices_coupons.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231180000_answer_writing_telegram_copies):
-- coupon codes and GST invoices. Safe to run again. Service role only (server
-- functions); students reach these through the website's server code.

-- Coupon codes the admin makes: a percent or a flat amount off, for some or
-- all plans and test series, with optional dates and a use limit.
CREATE TABLE IF NOT EXISTS public.aw_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_-]{3,24}$'),
  kind text NOT NULL CHECK (kind IN ('percent', 'flat')),
  -- Percent (1-100) or paise off.
  value integer NOT NULL CHECK (value > 0),
  -- Plans (and test series' plans) it works for; empty means all.
  plan_ids uuid[] NOT NULL DEFAULT '{}',
  max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
  uses integer NOT NULL DEFAULT 0,
  once_per_student boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.aw_coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_coupons FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_coupons TO service_role;

-- A purchase remembers its coupon, the price before it, and its invoice.
-- billing: { name, gstin, state } the student adds for their invoice.
ALTER TABLE public.aw_subscriptions
  ADD COLUMN IF NOT EXISTS coupon_id uuid REFERENCES public.aw_coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code text,
  ADD COLUMN IF NOT EXISTS list_price_paise integer,
  ADD COLUMN IF NOT EXISTS discount_paise integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS invoice_no text,
  ADD COLUMN IF NOT EXISTS billing jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS aw_subscriptions_invoice_no_key
  ON public.aw_subscriptions (invoice_no) WHERE invoice_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS aw_subscriptions_coupon_idx
  ON public.aw_subscriptions (coupon_id) WHERE coupon_id IS NOT NULL;

-- The seller's details printed on every invoice (one row).
CREATE TABLE IF NOT EXISTS public.aw_invoice_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  legal_name text NOT NULL DEFAULT '',
  gstin text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  -- State name; its GST code is the GSTIN's first two digits.
  state text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  sac text NOT NULL DEFAULT '999293',
  gst_rate numeric(4, 2) NOT NULL DEFAULT 18 CHECK (gst_rate >= 0 AND gst_rate <= 28),
  prefix text NOT NULL DEFAULT 'FG' CHECK (prefix ~ '^[A-Z0-9-]{1,8}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.aw_invoice_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_invoice_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_invoice_settings TO service_role;

-- Invoice numbers run in order within each series (prefix and financial
-- year), with no gaps.
CREATE TABLE IF NOT EXISTS public.aw_invoice_counters (
  series text PRIMARY KEY,
  last integer NOT NULL DEFAULT 0
);

ALTER TABLE public.aw_invoice_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_invoice_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_invoice_counters TO service_role;

-- Gives a paid purchase its invoice number once ("FG/2026-27/0001") and
-- returns it; a purchase that already has one keeps it.
CREATE OR REPLACE FUNCTION public.aw_assign_invoice(p_sub uuid, p_series text)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  current_no text;
  n integer;
BEGIN
  SELECT invoice_no INTO current_no
  FROM public.aw_subscriptions
  WHERE id = p_sub
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF current_no IS NOT NULL THEN
    RETURN current_no;
  END IF;
  INSERT INTO public.aw_invoice_counters (series, last) VALUES (p_series, 1)
  ON CONFLICT (series) DO UPDATE SET last = aw_invoice_counters.last + 1
  RETURNING last INTO n;
  current_no := p_series || '/' || lpad(n::text, 4, '0');
  UPDATE public.aw_subscriptions SET invoice_no = current_no WHERE id = p_sub;
  RETURN current_no;
END;
$$;

REVOKE ALL ON FUNCTION public.aw_assign_invoice(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aw_assign_invoice(uuid, text) TO service_role;

-- Counts one use of a coupon. With p_limit, refuses (returns false) once the
-- coupon's limit is reached; without it (a payment already made), always counts.
CREATE OR REPLACE FUNCTION public.aw_use_coupon(p_coupon uuid, p_limit boolean)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  done integer;
BEGIN
  UPDATE public.aw_coupons
  SET uses = uses + 1, updated_at = now()
  WHERE id = p_coupon
    AND (NOT p_limit OR max_uses IS NULL OR uses < max_uses);
  GET DIAGNOSTICS done = ROW_COUNT;
  RETURN done > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.aw_use_coupon(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aw_use_coupon(uuid, boolean) TO service_role;

-- A coupon that makes a purchase free gives it without payment, recorded as
-- a coupon sale.
DO $$
BEGIN
  ALTER TABLE public.aw_subscriptions DROP CONSTRAINT IF EXISTS aw_subscriptions_source_check;
  ALTER TABLE public.aw_subscriptions
    ADD CONSTRAINT aw_subscriptions_source_check CHECK (source IN ('razorpay', 'admin', 'coupon'));
END $$;


-- ============================================================
-- 20261231200000_answer_writing_reevaluations.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231190000_answer_writing_invoices_coupons):
-- re-evaluation requests. A student asks once per checked copy, with a reason,
-- within a few days of getting it back; a mentor looks again and keeps or
-- changes the marks, with a reply and optionally a new checked PDF. Safe to
-- run again. Service role only (server functions).
CREATE TABLE IF NOT EXISTS public.aw_reevals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Once per copy.
  copy_id uuid NOT NULL UNIQUE REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  -- The marks when asked, and after the mentor's decision.
  old_marks numeric,
  max_marks numeric,
  new_marks numeric,
  reply text NOT NULL DEFAULT '',
  mentor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  -- The checked PDF before a mentor replaced it, kept for the record.
  old_checked_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);

CREATE INDEX IF NOT EXISTS aw_reevals_open_idx ON public.aw_reevals (status, created_at);
CREATE INDEX IF NOT EXISTS aw_reevals_user_idx ON public.aw_reevals (user_id);

ALTER TABLE public.aw_reevals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_reevals FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_reevals TO service_role;


-- ============================================================
-- 20261231210000_answer_writing_subjects_chat_ratings.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231200000_answer_writing_reevaluations):
-- papers and subjects on copies, daily answers to any questions counted per
-- question, a chat on each copy, and students' ratings of the checking.
-- Safe to run again. Service role only (server functions).

-- The papers and subjects a student picks from when sending a copy; the admin
-- edits the list. Copies keep the names as picked.
CREATE TABLE IF NOT EXISTS public.aw_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paper text NOT NULL CHECK (length(paper) BETWEEN 1 AND 80),
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 120),
  position integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (paper, subject)
);

ALTER TABLE public.aw_subjects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_subjects FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_subjects TO service_role;

-- A starting list for RAS Mains; the admin can change it.
INSERT INTO public.aw_subjects (paper, subject, position) VALUES
  ('Paper I', 'History, Art, Culture and Heritage of Rajasthan', 10),
  ('Paper I', 'Indian History and Culture', 11),
  ('Paper I', 'History of the Modern World', 12),
  ('Paper I', 'Economic Concepts and Indian Economy', 13),
  ('Paper I', 'Economy of Rajasthan', 14),
  ('Paper I', 'Sociology, Management and Business Administration', 15),
  ('Paper I', 'Accounting and Auditing', 16),
  ('Paper II', 'Logical Reasoning, Mental Ability and Basic Numeracy', 20),
  ('Paper II', 'General Science and Technology', 21),
  ('Paper II', 'Earth Science (Geography and Geology)', 22),
  ('Paper III', 'Indian Political System, World Politics and Current Affairs', 30),
  ('Paper III', 'Concepts, Issues and Dynamics of Public Administration', 31),
  ('Paper III', 'Sports and Yoga, Behaviour and Law', 32),
  ('Paper IV', 'General Hindi', 40),
  ('Paper IV', 'General English', 41),
  ('Essay', 'Essay', 50)
ON CONFLICT (paper, subject) DO NOTHING;

-- On each copy: the paper and subject picked, how many questions it holds
-- (a daily copy uses one of the day's answers per question), and which pages
-- hold which questions: [{ pages, questions }] per file, in order.
ALTER TABLE public.aw_copies
  ADD COLUMN IF NOT EXISTS paper text,
  ADD COLUMN IF NOT EXISTS subject text,
  ADD COLUMN IF NOT EXISTS question_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS parts jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  ALTER TABLE public.aw_copies DROP CONSTRAINT IF EXISTS aw_copies_question_count_check;
  ALTER TABLE public.aw_copies
    ADD CONSTRAINT aw_copies_question_count_check CHECK (question_count BETWEEN 1 AND 40);
END $$;

CREATE INDEX IF NOT EXISTS aw_copies_daily_day_idx
  ON public.aw_copies (user_id, kind, created_at);

-- Messages about a copy between the student and the checking team.
CREATE TABLE IF NOT EXISTS public.aw_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id uuid NOT NULL REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  side text NOT NULL CHECK (side IN ('student', 'staff')),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_messages_copy_idx ON public.aw_messages (copy_id, created_at);
CREATE INDEX IF NOT EXISTS aw_messages_recent_idx ON public.aw_messages (side, created_at);

-- When each person last read a copy's chat, for unread counts.
CREATE TABLE IF NOT EXISTS public.aw_chat_seen (
  copy_id uuid NOT NULL REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (copy_id, user_id)
);

-- A student's rating of how their copy was checked: one per copy.
CREATE TABLE IF NOT EXISTS public.aw_ratings (
  copy_id uuid PRIMARY KEY REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Who checked it, kept for their average.
  evaluator_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '' CHECK (length(comment) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_ratings_evaluator_idx ON public.aw_ratings (evaluator_id, created_at);

ALTER TABLE public.aw_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_chat_seen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_ratings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_messages, public.aw_chat_seen, public.aw_ratings
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_messages, public.aw_chat_seen, public.aw_ratings TO service_role;


-- ============================================================
-- 20261231220000_answer_writing_reminders.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231210000_answer_writing_subjects_chat_ratings):
-- reminders on Telegram. Which reminders each student has had (so none is sent
-- twice), and students who turned them off. The admin's settings (on or off,
-- morning and evening times) are in bot_settings under aw_reminders.
-- Safe to run again. Service role only (server functions).

-- One row per reminder sent: kind is morning, evening, test or plan_end; ref
-- is the India day, the test or the plan bought.
CREATE TABLE IF NOT EXISTS public.aw_reminders (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('morning', 'evening', 'test', 'plan_end')),
  ref text NOT NULL CHECK (length(ref) BETWEEN 1 AND 64),
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, ref)
);
CREATE INDEX IF NOT EXISTS aw_reminders_sent_idx ON public.aw_reminders (sent_at);

-- A student's choice; no row means reminders are on.
CREATE TABLE IF NOT EXISTS public.aw_reminder_prefs (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.aw_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_reminder_prefs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_reminders, public.aw_reminder_prefs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_reminders, public.aw_reminder_prefs TO service_role;


-- ============================================================
-- 20261231230000_answer_writing_payouts.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231220000_answer_writing_reminders):
-- staff payouts. One row each time the admin pays an evaluator or mentor for
-- a period, and the earnings it covered. Safe to run again. Service role only
-- (server functions).

CREATE TABLE IF NOT EXISTS public.aw_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The India days the earnings were made on.
  period_from date NOT NULL,
  period_to date NOT NULL,
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  items integer NOT NULL CHECK (items >= 0),
  -- UPI or bank reference, or a note.
  reference text NOT NULL DEFAULT '' CHECK (length(reference) <= 200),
  paid_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_from <= period_to)
);
CREATE INDEX IF NOT EXISTS aw_payouts_staff_idx ON public.aw_payouts (staff_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS aw_payouts_paid_idx ON public.aw_payouts (paid_at DESC);

-- The payout that paid each earning (none for earnings paid before this ran).
ALTER TABLE public.aw_earnings ADD COLUMN IF NOT EXISTS payout_id uuid
  REFERENCES public.aw_payouts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS aw_earnings_payout_idx ON public.aw_earnings (payout_id);
CREATE INDEX IF NOT EXISTS aw_earnings_unpaid_idx ON public.aw_earnings (created_at)
  WHERE paid_at IS NULL;

ALTER TABLE public.aw_payouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_payouts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_payouts TO service_role;


-- ============================================================
-- 20261231240000_answer_writing_late_alerts.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231230000_answer_writing_payouts):
-- late-copy alerts on Telegram. One row per copy and stage once mentors (and
-- the evaluator holding it) have been told it is waiting too long, so no
-- alert goes twice. The admin's settings are in bot_settings under
-- aw_late_alerts. Safe to run again. Service role only (server functions).

-- stage: 'warn' once it passes the admin's hours (36 by default), 'late' once
-- it passes two days.
CREATE TABLE IF NOT EXISTS public.aw_late_alerts (
  copy_id uuid NOT NULL REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  stage text NOT NULL CHECK (stage IN ('warn', 'late')),
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (copy_id, stage)
);
CREATE INDEX IF NOT EXISTS aw_late_alerts_sent_idx ON public.aw_late_alerts (sent_at);

ALTER TABLE public.aw_late_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_late_alerts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_late_alerts TO service_role;


-- ============================================================
-- 20261231250000_answer_writing_feedback.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231240000_answer_writing_late_alerts):
-- ready-made feedback that evaluators insert into a copy's feedback in one
-- tap. A comment with no owner is the team's (kept by the admin and mentors);
-- one with an owner is that staff member's own. Paper and subject, when set,
-- show it only on copies of that paper or subject. Safe to run again. Service
-- role only (server functions).

CREATE TABLE IF NOT EXISTS public.aw_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 600),
  paper text CHECK (paper IS NULL OR length(paper) BETWEEN 1 AND 80),
  subject text CHECK (subject IS NULL OR length(subject) BETWEEN 1 AND 120),
  position integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- A subject belongs to a paper.
  CHECK (subject IS NULL OR paper IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS aw_feedback_owner_idx ON public.aw_feedback (owner_id, position);

ALTER TABLE public.aw_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_feedback FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_feedback TO service_role;


-- ============================================================
-- 20261231260000_answer_writing_renewal.sql
-- ============================================================

-- RAS Mains answer writing (after 20261231250000_answer_writing_feedback):
-- plan renewal. Buying a plan the student already has running queues the new
-- one to start when the current one ends, so its start can be in the future;
-- paid_at keeps when it was bought, for invoices and sales. Safe to run again.

ALTER TABLE public.aw_subscriptions ADD COLUMN IF NOT EXISTS paid_at timestamptz;

-- Plans bought before this: they started when they were paid for.
UPDATE public.aw_subscriptions
  SET paid_at = COALESCE(starts_at, created_at)
  WHERE paid_at IS NULL AND status <> 'pending';

CREATE INDEX IF NOT EXISTS aw_subscriptions_plan_user_idx
  ON public.aw_subscriptions (user_id, plan_id, ends_at DESC);


COMMIT;

-- Tell the API to see the new tables straight away.
NOTIFY pgrst, 'reload schema';
