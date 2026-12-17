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
