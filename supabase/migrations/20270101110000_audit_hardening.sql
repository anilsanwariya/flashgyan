-- Hardening from the security audit of 23 December 2026 (ADR-060). Safe to run again.
-- Needs the answer-writing migrations up to 20261231260000_answer_writing_renewal.
-- Nothing here changes what the website does for students, staff or admins.
--
-- 1. The private aw-copies bucket refuses files over 50 MB and anything but PDFs and
--    images (the server still checks a student's copy: a PDF of 25 MB and 40 pages at most).
-- 2. Marks, amounts and coupon percents are checked by the database too.
-- 3. Tables only the server uses (row security on, no policies) lose the default grants
--    to the public and signed-in keys, so row security is not the only lock.
-- 4. The four admin policies on bot_flashcards, bot_mcq_tests, bot_mcq_questions and
--    bot_users call private.has_role (signed-in users can't call public.has_role, so these
--    policies never let an admin in).
-- 5. The scheduler secret made with md5(random()) is replaced once with one from the
--    database's secure random source, and the scheduled jobs are updated to send it.

-- 1. Upload limits on aw-copies -----------------------------------------------------------

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    UPDATE storage.buckets
    SET file_size_limit = 50 * 1024 * 1024,
        allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
    WHERE id = 'aw-copies';
  END IF;
END $$;

-- 2. Checks on marks, amounts and percents ------------------------------------------------
-- Added NOT VALID (so rows already there can't stop this running), then validated when
-- every row passes; either way new and changed rows are checked.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('aw_subscriptions', 'aw_subscriptions_amounts_check',
        'amount_paise >= 0 AND discount_paise >= 0 AND (list_price_paise IS NULL OR list_price_paise >= 0)'),
      ('aw_copies', 'aw_copies_marks_check',
        '(max_marks IS NULL OR max_marks > 0) AND (marks IS NULL OR (marks >= 0 AND (max_marks IS NULL OR marks <= max_marks)))'),
      ('aw_reevals', 'aw_reevals_marks_check',
        '(old_marks IS NULL OR old_marks >= 0) AND (new_marks IS NULL OR (new_marks >= 0 AND (max_marks IS NULL OR new_marks <= max_marks)))'),
      ('aw_coupons', 'aw_coupons_percent_check', 'kind <> ''percent'' OR value <= 100'),
      ('aw_payouts', 'aw_payouts_items_check', 'items >= 0')
    ) AS v (tbl, name, rule)
  LOOP
    IF to_regclass(format('public.%I', r.tbl)) IS NULL THEN
      CONTINUE;
    END IF;
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = r.name AND conrelid = format('public.%I', r.tbl)::regclass
      ) THEN
        EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s) NOT VALID',
          r.tbl, r.name, r.rule);
      END IF;
    EXCEPTION WHEN undefined_column THEN
      RAISE NOTICE 'Skipped % on %: a column is missing.', r.name, r.tbl;
      CONTINUE;
    END;
    -- Separate, so rows that break it leave the NOT VALID check in place.
    BEGIN
      EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I', r.tbl, r.name);
    EXCEPTION WHEN check_violation THEN
      RAISE NOTICE 'Some % rows break %; it applies to new and changed rows only.', r.tbl, r.name;
    END;
  END LOOP;
END $$;

-- 3. No default grants on server-only tables ----------------------------------------------

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND c.relrowsecurity
      AND NOT EXISTS (
        SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname
      )
  LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t.relname);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t.relname);
  END LOOP;
END $$;

-- 4. Admin policies on the bot tables -----------------------------------------------------

DO $$
BEGIN
  IF to_regclass('public.bot_flashcards') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins manage bot_flashcards" ON public.bot_flashcards;
    CREATE POLICY "Admins manage bot_flashcards" ON public.bot_flashcards
      FOR ALL TO authenticated
      USING (private.has_role(auth.uid(), 'admin'::public.app_role))
      WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));
  END IF;
  IF to_regclass('public.bot_mcq_tests') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins manage bot_mcq_tests" ON public.bot_mcq_tests;
    CREATE POLICY "Admins manage bot_mcq_tests" ON public.bot_mcq_tests
      FOR ALL TO authenticated
      USING (private.has_role(auth.uid(), 'admin'::public.app_role))
      WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));
  END IF;
  IF to_regclass('public.bot_mcq_questions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins manage bot_mcq_questions" ON public.bot_mcq_questions;
    CREATE POLICY "Admins manage bot_mcq_questions" ON public.bot_mcq_questions
      FOR ALL TO authenticated
      USING (private.has_role(auth.uid(), 'admin'::public.app_role))
      WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));
  END IF;
  IF to_regclass('public.bot_users') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins read bot_users" ON public.bot_users;
    CREATE POLICY "Admins read bot_users" ON public.bot_users
      FOR SELECT TO authenticated
      USING (private.has_role(auth.uid(), 'admin'::public.app_role));
  END IF;
END $$;

-- 5. A strong scheduler secret, once ------------------------------------------------------

DO $$
DECLARE
  old_secret text;
  new_secret text;
  j record;
BEGIN
  IF EXISTS (SELECT 1 FROM public.bot_settings WHERE key = 'cron_secret_rotated') THEN
    RETURN;
  END IF;
  SELECT value #>> '{}' INTO old_secret FROM public.bot_settings WHERE key = 'cron_secret';
  -- Two random UUIDs: 244 random bits from the secure random source, as 64 hex characters.
  new_secret := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO public.bot_settings (key, value) VALUES ('cron_secret', to_jsonb(new_secret))
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
  IF old_secret IS NOT NULL AND length(old_secret) >= 32 AND to_regclass('cron.job') IS NOT NULL THEN
    FOR j IN SELECT jobid, command FROM cron.job WHERE strpos(command, old_secret) > 0 LOOP
      PERFORM cron.alter_job(j.jobid, command := replace(j.command, old_secret, new_secret));
    END LOOP;
  END IF;
  INSERT INTO public.bot_settings (key, value) VALUES ('cron_secret_rotated', to_jsonb(now()))
  ON CONFLICT (key) DO NOTHING;
END $$;

NOTIFY pgrst, 'reload schema';
