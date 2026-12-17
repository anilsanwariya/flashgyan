-- RAS Mains answer writing (after 20261231180000_answer_writing_telegram_copies):
-- coupon codes and GST invoices. Safe to run again. Service role only (server
-- functions); students reach these through the website's server code.

-- Coupon codes the admin makes: a percent or a flat amount off, for some or
-- all plans and test series, with optional dates and a use limit.
CREATE TABLE IF NOT EXISTS public.aw_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_-]{3,24}$'),
  kind text NOT NULL CHECK (kind IN ('percent', 'flat')),
  -- Percent (1-100) or paise off.
  value integer NOT NULL CHECK (value > 0),
  -- Plans (and test series' plans) it works for; empty means all.
  plan_ids uuid[] NOT NULL DEFAULT '{}',
  max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
  uses integer NOT NULL DEFAULT 0,
  once_per_student boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.aw_coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_coupons FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_coupons TO service_role;

-- A purchase remembers its coupon, the price before it, and its invoice.
-- billing: { name, gstin, state } the student adds for their invoice.
ALTER TABLE public.aw_subscriptions
  ADD COLUMN IF NOT EXISTS coupon_id uuid REFERENCES public.aw_coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code text,
  ADD COLUMN IF NOT EXISTS list_price_paise integer,
  ADD COLUMN IF NOT EXISTS discount_paise integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS invoice_no text,
  ADD COLUMN IF NOT EXISTS billing jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS aw_subscriptions_invoice_no_key
  ON public.aw_subscriptions (invoice_no) WHERE invoice_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS aw_subscriptions_coupon_idx
  ON public.aw_subscriptions (coupon_id) WHERE coupon_id IS NOT NULL;

-- The seller's details printed on every invoice (one row).
CREATE TABLE IF NOT EXISTS public.aw_invoice_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  legal_name text NOT NULL DEFAULT '',
  gstin text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  -- State name; its GST code is the GSTIN's first two digits.
  state text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  sac text NOT NULL DEFAULT '999293',
  gst_rate numeric(4, 2) NOT NULL DEFAULT 18 CHECK (gst_rate >= 0 AND gst_rate <= 28),
  prefix text NOT NULL DEFAULT 'FG' CHECK (prefix ~ '^[A-Z0-9-]{1,8}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.aw_invoice_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_invoice_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_invoice_settings TO service_role;

-- Invoice numbers run in order within each series (prefix and financial
-- year), with no gaps.
CREATE TABLE IF NOT EXISTS public.aw_invoice_counters (
  series text PRIMARY KEY,
  last integer NOT NULL DEFAULT 0
);

ALTER TABLE public.aw_invoice_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aw_invoice_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.aw_invoice_counters TO service_role;

-- Gives a paid purchase its invoice number once ("FG/2026-27/0001") and
-- returns it; a purchase that already has one keeps it.
CREATE OR REPLACE FUNCTION public.aw_assign_invoice(p_sub uuid, p_series text)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  current_no text;
  n integer;
BEGIN
  SELECT invoice_no INTO current_no
  FROM public.aw_subscriptions
  WHERE id = p_sub
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF current_no IS NOT NULL THEN
    RETURN current_no;
  END IF;
  INSERT INTO public.aw_invoice_counters (series, last) VALUES (p_series, 1)
  ON CONFLICT (series) DO UPDATE SET last = aw_invoice_counters.last + 1
  RETURNING last INTO n;
  current_no := p_series || '/' || lpad(n::text, 4, '0');
  UPDATE public.aw_subscriptions SET invoice_no = current_no WHERE id = p_sub;
  RETURN current_no;
END;
$$;

REVOKE ALL ON FUNCTION public.aw_assign_invoice(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aw_assign_invoice(uuid, text) TO service_role;

-- Counts one use of a coupon. With p_limit, refuses (returns false) once the
-- coupon's limit is reached; without it (a payment already made), always counts.
CREATE OR REPLACE FUNCTION public.aw_use_coupon(p_coupon uuid, p_limit boolean)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  done integer;
BEGIN
  UPDATE public.aw_coupons
  SET uses = uses + 1, updated_at = now()
  WHERE id = p_coupon
    AND (NOT p_limit OR max_uses IS NULL OR uses < max_uses);
  GET DIAGNOSTICS done = ROW_COUNT;
  RETURN done > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.aw_use_coupon(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aw_use_coupon(uuid, boolean) TO service_role;

-- A coupon that makes a purchase free gives it without payment, recorded as
-- a coupon sale.
DO $$
BEGIN
  ALTER TABLE public.aw_subscriptions DROP CONSTRAINT IF EXISTS aw_subscriptions_source_check;
  ALTER TABLE public.aw_subscriptions
    ADD CONSTRAINT aw_subscriptions_source_check CHECK (source IN ('razorpay', 'admin', 'coupon'));
END $$;
