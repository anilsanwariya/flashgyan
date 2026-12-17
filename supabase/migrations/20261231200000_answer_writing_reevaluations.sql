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
