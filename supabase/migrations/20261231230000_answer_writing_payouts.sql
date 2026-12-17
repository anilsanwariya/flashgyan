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
