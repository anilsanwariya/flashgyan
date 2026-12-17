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
