-- Money and limits fixes from the security audit of 23 December 2026 (ADR-058).
-- Safe to run again. Needs the answer-writing migrations up to
-- 20261231260000_answer_writing_renewal. Service role only (server functions).
-- Until it runs, the website keeps the old behaviour: coupons through
-- aw_use_coupon, the daily answer check in the server code, and an answer
-- check that fails isn't given back.
--
-- * aw_coupon_claims and aw_claim_coupon: a once-per-student coupon is claimed
--   inside the database, one claim per student, so several taps at once can't
--   start several free plans with it.
-- * aw_send_daily: a daily copy is counted against the day it was started and
--   sent in the same step, one student at a time, so copies sent at the same
--   moment can't all pass the day's limit.
-- * saathi_release_rate_limit: gives back one hit, for an answer check that
--   was counted before it ran and then failed.

-- Coupon claims -----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.aw_coupon_claims (
  coupon_id uuid NOT NULL REFERENCES public.aw_coupons (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coupon_id, user_id)
);

ALTER TABLE public.aw_coupon_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_coupon_claims FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_coupon_claims TO service_role;

-- Students who already used a once-per-student coupon before this ran.
INSERT INTO public.aw_coupon_claims (coupon_id, user_id)
SELECT DISTINCT s.coupon_id, s.user_id
FROM public.aw_subscriptions s
JOIN public.aw_coupons c ON c.id = s.coupon_id
WHERE c.once_per_student AND s.status <> 'pending'
ON CONFLICT DO NOTHING;

-- Counts one use of a coupon by a student, under a lock on the coupon so uses
-- run one at a time. With p_limit (a free plan, before it starts) it refuses
-- once the coupon is used up ('used_up') or, for a once-per-student coupon,
-- once this student has claimed it ('already_used'). Without it (a payment
-- already made) it always counts. Returns 'ok', 'used_up', 'already_used' or
-- 'not_found'.
CREATE OR REPLACE FUNCTION public.aw_claim_coupon(p_coupon uuid, p_user uuid, p_limit boolean)
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  c record;
  n integer;
BEGIN
  SELECT once_per_student, max_uses, uses INTO c
  FROM public.aw_coupons WHERE id = p_coupon FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;
  IF p_limit AND c.max_uses IS NOT NULL AND c.uses >= c.max_uses THEN
    RETURN 'used_up';
  END IF;
  IF c.once_per_student THEN
    INSERT INTO public.aw_coupon_claims (coupon_id, user_id)
    VALUES (p_coupon, p_user)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n = 0 AND p_limit THEN
      RETURN 'already_used';
    END IF;
  END IF;
  UPDATE public.aw_coupons SET uses = uses + 1, updated_at = now() WHERE id = p_coupon;
  RETURN 'ok';
END;
$$;

-- Gives back a claim made for a free plan that then failed to start.
CREATE OR REPLACE FUNCTION public.aw_unclaim_coupon(p_coupon uuid, p_user uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM 1 FROM public.aw_coupons WHERE id = p_coupon FOR UPDATE;
  DELETE FROM public.aw_coupon_claims WHERE coupon_id = p_coupon AND user_id = p_user;
  UPDATE public.aw_coupons
  SET uses = greatest(uses - 1, 0), updated_at = now()
  WHERE id = p_coupon;
END;
$$;

REVOKE ALL ON FUNCTION public.aw_claim_coupon(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aw_claim_coupon(uuid, uuid, boolean) TO service_role;
REVOKE ALL ON FUNCTION public.aw_unclaim_coupon(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aw_unclaim_coupon(uuid, uuid) TO service_role;

-- Sending a daily copy ------------------------------------------------------------

-- Sends a daily copy (draft to submitted) if the day it was started still has
-- room: questions in this student's daily copies started from p_since (that
-- day's India midnight) to a day later, plus p_count, must stay within
-- p_limit (no limit when null). One send at a time for each student.
-- Returns 'ok', 'daily_limit', 'already' (not a draft any more), 'not_daily'
-- or 'not_found'.
CREATE OR REPLACE FUNCTION public.aw_send_daily(
  p_copy uuid,
  p_user uuid,
  p_pages integer,
  p_path text,
  p_parts jsonb,
  p_count integer,
  p_limit integer,
  p_since timestamptz
)
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  c record;
  used integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('aw_send_daily:' || p_user::text));

  SELECT kind, status INTO c
  FROM public.aw_copies WHERE id = p_copy AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;
  IF c.status <> 'draft' THEN
    RETURN 'already';
  END IF;
  IF c.kind <> 'daily' THEN
    RETURN 'not_daily';
  END IF;

  IF p_limit IS NOT NULL THEN
    SELECT coalesce(sum(question_count), 0) INTO used
    FROM public.aw_copies
    WHERE user_id = p_user AND kind = 'daily' AND status <> 'draft'
      AND created_at >= p_since AND created_at < p_since + interval '1 day'
      AND id <> p_copy;
    IF used + p_count > p_limit THEN
      RETURN 'daily_limit';
    END IF;
  END IF;

  UPDATE public.aw_copies
  SET status = 'submitted',
      pages = p_pages,
      answer_path = p_path,
      parts = coalesce(p_parts, '[]'::jsonb),
      question_count = p_count,
      submitted_at = now(),
      updated_at = now()
  WHERE id = p_copy;
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.aw_send_daily(uuid, uuid, integer, text, jsonb, integer, integer, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aw_send_daily(uuid, uuid, integer, text, jsonb, integer, integer, timestamptz)
  TO service_role;

-- Giving back a counted hit -------------------------------------------------------

CREATE OR REPLACE FUNCTION public.saathi_release_rate_limit(rl_key text)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  UPDATE public.saathi_rate_limits SET hits = greatest(hits - 1, 0) WHERE key = rl_key;
$$;

REVOKE ALL ON FUNCTION public.saathi_release_rate_limit(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.saathi_release_rate_limit(text) TO service_role;

NOTIFY pgrst, 'reload schema';
