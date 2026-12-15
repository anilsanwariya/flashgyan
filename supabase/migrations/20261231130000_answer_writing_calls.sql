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
