-- Student accounts: a Telegram profile can belong to one website account
-- (Supabase Auth user), so the mini app signs that student in automatically.
-- Linking happens only through the server (service role); students never
-- write this column themselves. Safe to run again.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_id_key
  ON public.profiles (user_id) WHERE user_id IS NOT NULL;
