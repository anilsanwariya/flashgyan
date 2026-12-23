-- Students can delete their own account (security audit of 23 December 2026, ADR-059).
-- Safe to run again. Needs the answer-writing migrations up to
-- 20261231260000_answer_writing_renewal. Service role only (server functions).
-- Until it runs, "Delete my account" says it isn't available yet and nothing is deleted.
--
-- * Purchases (aw_subscriptions) and staff pay (aw_earnings, aw_payouts) are kept when an
--   account is deleted, with the account link cleared (and an earning's copy or call link
--   when the student's copy or call goes): invoices must be kept for tax, and
--   the books must still add up. Before this, deleting a user deleted them.
-- * aw_forget_user removes what the cascades don't: unpaid orders, unused Telegram link
--   codes, and, for the Telegram linked to the account, its profile,
--   bot sessions and SAATHI chat memory. The website then removes the student's files and
--   the auth user, which cascades to everything else that is theirs.

-- Keep money records: account links become nullable and are cleared on delete ------------

DO $$
DECLARE
  t record;
  con text;
BEGIN
  FOR t IN
    SELECT * FROM (VALUES
      ('aw_subscriptions', 'user_id'),
      ('aw_earnings', 'staff_id'),
      ('aw_payouts', 'staff_id')
    ) AS v (tbl, col)
  LOOP
    IF to_regclass(format('public.%I', t.tbl)) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', t.tbl, t.col);
    -- The foreign key from this column to auth.users, whatever it was named.
    con := NULL;
    SELECT c.conname INTO con
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = format('public.%I', t.tbl)::regclass
      AND c.contype = 'f'
      AND c.confrelid = 'auth.users'::regclass
      AND a.attname = t.col
    LIMIT 1;
    IF con IS NOT NULL AND (
      SELECT confdeltype FROM pg_constraint
      WHERE conname = con AND conrelid = format('public.%I', t.tbl)::regclass
    ) <> 'n' THEN
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', t.tbl, con);
      con := NULL;
    END IF;
    IF con IS NULL THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES auth.users (id) ON DELETE SET NULL',
        t.tbl, t.tbl || '_' || t.col || '_fkey', t.col
      );
    END IF;
  END LOOP;
END $$;

-- A staff earning stays when the student's copy or call it was for is deleted: its link
-- is cleared instead of deleting the earning (paid ones are part of a payout).
DO $$
DECLARE
  t record;
  con text;
BEGIN
  IF to_regclass('public.aw_earnings') IS NULL THEN
    RETURN;
  END IF;
  ALTER TABLE public.aw_earnings DROP CONSTRAINT IF EXISTS aw_earnings_one_item;
  ALTER TABLE public.aw_earnings
    ADD CONSTRAINT aw_earnings_one_item CHECK (copy_id IS NULL OR call_id IS NULL);
  FOR t IN
    SELECT * FROM (VALUES ('copy_id', 'aw_copies'), ('call_id', 'aw_calls')) AS v (col, ref)
  LOOP
    IF to_regclass(format('public.%I', t.ref)) IS NULL OR NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'aw_earnings' AND column_name = t.col
    ) THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.aw_earnings ALTER COLUMN %I DROP NOT NULL', t.col);
    FOR con IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
      WHERE c.conrelid = 'public.aw_earnings'::regclass
        AND c.contype = 'f'
        AND c.confrelid = format('public.%I', t.ref)::regclass
        AND a.attname = t.col
        AND c.confdeltype <> 'n'
    LOOP
      EXECUTE format('ALTER TABLE public.aw_earnings DROP CONSTRAINT %I', con);
    END LOOP;
    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
      WHERE c.conrelid = 'public.aw_earnings'::regclass
        AND c.contype = 'f'
        AND c.confrelid = format('public.%I', t.ref)::regclass
        AND a.attname = t.col
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.aw_earnings ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.%I (id) ON DELETE SET NULL',
        'aw_earnings_' || t.col || '_fkey', t.col, t.ref
      );
    END IF;
  END LOOP;
END $$;

-- Rate-limit counters (saathi_rate_limits) are kept: they hold only an id and a count, are
-- swept after two days, and deleting them would let a Telegram user reset the day's
-- answer checks by deleting and remaking an account.

-- What the cascades leave behind ----------------------------------------------------------

CREATE OR REPLACE FUNCTION public.aw_forget_user(p_user uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_chat bigint;
  t text;
BEGIN
  SELECT telegram_id INTO v_chat FROM public.profiles WHERE user_id = p_user;

  DELETE FROM public.aw_subscriptions WHERE user_id = p_user AND status = 'pending';
  DELETE FROM public.bot_settings
  WHERE key LIKE 'tg\_link:%' AND value ->> 'user_id' = p_user::text;
  IF to_regclass('public.atlas_reports') IS NOT NULL THEN
    UPDATE public.atlas_reports SET user_id = NULL WHERE user_id = p_user;
  END IF;

  IF v_chat IS NOT NULL THEN
    -- The private chat with the bot has the Telegram user's id.
    FOREACH t IN ARRAY ARRAY[
      'bot_sessions', 'bot_copy_sessions', 'bot_check_sessions', 'bot_revision',
      'bot_daily_quiz', 'bot_users', 'bot_events'
    ] LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = t AND column_name = 'chat_id'
      ) THEN
        EXECUTE format('DELETE FROM public.%I WHERE chat_id = $1', t) USING v_chat;
      END IF;
    END LOOP;
    IF to_regclass('public.saathi_chat_history') IS NOT NULL THEN
      DELETE FROM public.saathi_chat_history WHERE user_id = v_chat::text;
    END IF;
    DELETE FROM public.profiles WHERE telegram_id = v_chat;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.aw_forget_user(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aw_forget_user(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
