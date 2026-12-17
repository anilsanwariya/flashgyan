-- RAS Mains answer writing (after 20261231200000_answer_writing_reevaluations):
-- papers and subjects on copies, daily answers to any questions counted per
-- question, a chat on each copy, and students' ratings of the checking.
-- Safe to run again. Service role only (server functions).

-- The papers and subjects a student picks from when sending a copy; the admin
-- edits the list. Copies keep the names as picked.
CREATE TABLE IF NOT EXISTS public.aw_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paper text NOT NULL CHECK (length(paper) BETWEEN 1 AND 80),
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 120),
  position integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (paper, subject)
);

ALTER TABLE public.aw_subjects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_subjects FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_subjects TO service_role;

-- A starting list for RAS Mains; the admin can change it.
INSERT INTO public.aw_subjects (paper, subject, position) VALUES
  ('Paper I', 'History, Art, Culture and Heritage of Rajasthan', 10),
  ('Paper I', 'Indian History and Culture', 11),
  ('Paper I', 'History of the Modern World', 12),
  ('Paper I', 'Economic Concepts and Indian Economy', 13),
  ('Paper I', 'Economy of Rajasthan', 14),
  ('Paper I', 'Sociology, Management and Business Administration', 15),
  ('Paper I', 'Accounting and Auditing', 16),
  ('Paper II', 'Logical Reasoning, Mental Ability and Basic Numeracy', 20),
  ('Paper II', 'General Science and Technology', 21),
  ('Paper II', 'Earth Science (Geography and Geology)', 22),
  ('Paper III', 'Indian Political System, World Politics and Current Affairs', 30),
  ('Paper III', 'Concepts, Issues and Dynamics of Public Administration', 31),
  ('Paper III', 'Sports and Yoga, Behaviour and Law', 32),
  ('Paper IV', 'General Hindi', 40),
  ('Paper IV', 'General English', 41),
  ('Essay', 'Essay', 50)
ON CONFLICT (paper, subject) DO NOTHING;

-- On each copy: the paper and subject picked, how many questions it holds
-- (a daily copy uses one of the day's answers per question), and which pages
-- hold which questions: [{ pages, questions }] per file, in order.
ALTER TABLE public.aw_copies
  ADD COLUMN IF NOT EXISTS paper text,
  ADD COLUMN IF NOT EXISTS subject text,
  ADD COLUMN IF NOT EXISTS question_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS parts jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  ALTER TABLE public.aw_copies DROP CONSTRAINT IF EXISTS aw_copies_question_count_check;
  ALTER TABLE public.aw_copies
    ADD CONSTRAINT aw_copies_question_count_check CHECK (question_count BETWEEN 1 AND 40);
END $$;

CREATE INDEX IF NOT EXISTS aw_copies_daily_day_idx
  ON public.aw_copies (user_id, kind, created_at);

-- Messages about a copy between the student and the checking team.
CREATE TABLE IF NOT EXISTS public.aw_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id uuid NOT NULL REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  side text NOT NULL CHECK (side IN ('student', 'staff')),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_messages_copy_idx ON public.aw_messages (copy_id, created_at);
CREATE INDEX IF NOT EXISTS aw_messages_recent_idx ON public.aw_messages (side, created_at);

-- When each person last read a copy's chat, for unread counts.
CREATE TABLE IF NOT EXISTS public.aw_chat_seen (
  copy_id uuid NOT NULL REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (copy_id, user_id)
);

-- A student's rating of how their copy was checked: one per copy.
CREATE TABLE IF NOT EXISTS public.aw_ratings (
  copy_id uuid PRIMARY KEY REFERENCES public.aw_copies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Who checked it, kept for their average.
  evaluator_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '' CHECK (length(comment) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aw_ratings_evaluator_idx ON public.aw_ratings (evaluator_id, created_at);

ALTER TABLE public.aw_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_chat_seen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aw_ratings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_messages, public.aw_chat_seen, public.aw_ratings
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_messages, public.aw_chat_seen, public.aw_ratings TO service_role;
