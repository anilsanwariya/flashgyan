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
