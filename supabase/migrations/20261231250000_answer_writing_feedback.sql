-- RAS Mains answer writing (after 20261231240000_answer_writing_late_alerts):
-- ready-made feedback that evaluators insert into a copy's feedback in one
-- tap. A comment with no owner is the team's (kept by the admin and mentors);
-- one with an owner is that staff member's own. Paper and subject, when set,
-- show it only on copies of that paper or subject. Safe to run again. Service
-- role only (server functions).

CREATE TABLE IF NOT EXISTS public.aw_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 600),
  paper text CHECK (paper IS NULL OR length(paper) BETWEEN 1 AND 80),
  subject text CHECK (subject IS NULL OR length(subject) BETWEEN 1 AND 120),
  position integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- A subject belongs to a paper.
  CHECK (subject IS NULL OR paper IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS aw_feedback_owner_idx ON public.aw_feedback (owner_id, position);

ALTER TABLE public.aw_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_feedback FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_feedback TO service_role;
