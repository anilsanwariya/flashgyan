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
