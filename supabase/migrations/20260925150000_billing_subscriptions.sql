-- Apply only after the Stripe prices, webhook and Vercel secrets are configured.
-- Existing barbershops keep their current access. New shops require a paid plan.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'barbershops'
      AND column_name = 'billing_required'
  ) THEN
    ALTER TABLE public.barbershops
      ADD COLUMN billing_required boolean NOT NULL DEFAULT true;
    UPDATE public.barbershops SET billing_required = false;
  END IF;
END $$;

ALTER TABLE public.barbershops
  ADD COLUMN IF NOT EXISTS billing_root_id uuid REFERENCES public.barbershops(id);

-- Existing owner UPDATE policies must not let a browser turn billing off or
-- attach its shop to somebody else's paid account.
CREATE OR REPLACE FUNCTION public.protect_billing_shop_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (NEW.billing_required IS DISTINCT FROM OLD.billing_required
      OR NEW.billing_root_id IS DISTINCT FROM OLD.billing_root_id)
      AND (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Campos de cobrança protegidos';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_billing_shop_fields_trigger ON public.barbershops;
CREATE TRIGGER protect_billing_shop_fields_trigger
  BEFORE UPDATE OF billing_required, billing_root_id ON public.barbershops
  FOR EACH ROW EXECUTE FUNCTION public.protect_billing_shop_fields();
REVOKE ALL ON FUNCTION public.protect_billing_shop_fields() FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.owner_shops (
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  PRIMARY KEY (owner_id, barbershop_id)
);
ALTER TABLE public.owner_shops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.owner_shops FROM anon, authenticated;
GRANT SELECT ON public.owner_shops TO authenticated;
DROP POLICY IF EXISTS owner_shops_read ON public.owner_shops;
CREATE POLICY owner_shops_read ON public.owner_shops FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));

INSERT INTO public.owner_shops (owner_id, barbershop_id)
SELECT id, barbershop_id FROM public.profiles
WHERE role = 'owner' AND barbershop_id IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.track_owner_shop() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.role = 'owner' AND NEW.barbershop_id IS NOT NULL THEN
    INSERT INTO public.owner_shops (owner_id, barbershop_id)
      VALUES (NEW.id, NEW.barbershop_id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS track_owner_shop_trigger ON public.profiles;
CREATE TRIGGER track_owner_shop_trigger AFTER INSERT OR UPDATE OF barbershop_id ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.track_owner_shop();
REVOKE ALL ON FUNCTION public.track_owner_shop() FROM PUBLIC, anon, authenticated;

-- The legacy onboarding RPC could be called repeatedly by an existing owner,
-- bypassing Empire's unit limit. Keep it for the first shop only.
CREATE OR REPLACE FUNCTION public.create_barbershop_for_owner(p_slug text, p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_shop uuid;
  v_slug text;
  v_is_first boolean;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Não autenticado'; END IF;
  PERFORM 1 FROM public.profiles WHERE id = (SELECT auth.uid())
    AND barbershop_id IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conta já possui barbearia. Use o plano Empire para criar outra unidade.'; END IF;
  v_slug := lower(btrim(p_slug));
  IF v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' THEN
    RAISE EXCEPTION 'Slug inválido (use letras, números e hífen)';
  END IF;
  SELECT NOT EXISTS (SELECT 1 FROM public.barbershops) INTO v_is_first;
  INSERT INTO public.barbershops (slug, name) VALUES (v_slug, btrim(p_name))
    RETURNING id INTO v_shop;
  UPDATE public.profiles SET role = 'owner', status = 'active',
    barbershop_id = v_shop,
    approved_at = CASE WHEN v_is_first THEN now() ELSE approved_at END
    WHERE id = (SELECT auth.uid());
  RETURN v_shop;
END $$;
REVOKE ALL ON FUNCTION public.create_barbershop_for_owner(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_barbershop_for_owner(text, text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.billing_accounts (
  barbershop_id uuid PRIMARY KEY REFERENCES public.barbershops(id) ON DELETE CASCADE,
  stripe_customer_id text UNIQUE,
  stripe_subscription_id text UNIQUE,
  stripe_price_id text,
  plan_id text CHECK (plan_id IN ('starter', 'pro', 'empire')),
  status text NOT NULL DEFAULT 'incomplete',
  current_period_end timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.billing_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_accounts FROM anon, authenticated;
GRANT SELECT ON public.billing_accounts TO authenticated;
DROP POLICY IF EXISTS billing_owner_read ON public.billing_accounts;
CREATE POLICY billing_owner_read ON public.billing_accounts FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'owner'
      AND p.barbershop_id = billing_accounts.barbershop_id
  ));

-- Prevent parallel requests from exceeding the Starter limit. The service role
-- writes subscription state; the browser cannot grant itself a paid plan.
CREATE OR REPLACE FUNCTION public.check_professional_plan_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE
  must_pay boolean;
  billing_shop_id uuid;
  current_plan text;
  current_status text;
  period_end timestamptz;
  active_count integer;
BEGIN
  SELECT billing_required, COALESCE(billing_root_id, id)
    INTO must_pay, billing_shop_id FROM public.barbershops
    WHERE id = NEW.barbershop_id FOR UPDATE;
  IF NOT must_pay THEN RETURN NEW; END IF;

  SELECT plan_id, status, current_period_end
    INTO current_plan, current_status, period_end
    FROM public.billing_accounts WHERE barbershop_id = billing_shop_id;
  IF current_plan IS NULL OR current_status NOT IN ('active', 'trialing')
    OR period_end IS NULL OR period_end <= now() THEN
    RAISE EXCEPTION 'Assinatura ativa necessária para adicionar profissionais.' USING ERRCODE = 'P0001';
  END IF;
  IF billing_shop_id <> NEW.barbershop_id AND current_plan <> 'empire' THEN
    RAISE EXCEPTION 'Esta unidade requer o plano Empire.';
  END IF;

  IF current_plan = 'starter' AND NEW.active THEN
    SELECT count(*) INTO active_count FROM public.professionals
      WHERE barbershop_id = NEW.barbershop_id AND active
        AND id IS DISTINCT FROM NEW.id;
    IF active_count >= 3 THEN
      RAISE EXCEPTION 'O plano Starter permite até 3 profissionais ativos.' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_professional_plan_limit_trigger ON public.professionals;
CREATE TRIGGER check_professional_plan_limit_trigger
  BEFORE INSERT OR UPDATE OF active, barbershop_id ON public.professionals
  FOR EACH ROW EXECUTE FUNCTION public.check_professional_plan_limit();

REVOKE ALL ON FUNCTION public.check_professional_plan_limit() FROM PUBLIC, anon, authenticated;

-- When a paid downgrade to Starter arrives, keep the three longest-standing
-- active professionals and pause the remainder (records remain intact).
CREATE OR REPLACE FUNCTION public.apply_starter_professional_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.plan_id = 'starter' AND NEW.status IN ('active','trialing')
     AND NEW.current_period_end > now() THEN
    WITH ranked AS (
      SELECT id, row_number() OVER (ORDER BY created_at, id) AS position
      FROM public.professionals WHERE barbershop_id = NEW.barbershop_id AND active
    )
    UPDATE public.professionals p SET active = false
      FROM ranked r WHERE p.id = r.id AND r.position > 3;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS apply_starter_professional_limit_trigger ON public.billing_accounts;
CREATE TRIGGER apply_starter_professional_limit_trigger
  AFTER INSERT OR UPDATE OF plan_id, status, current_period_end ON public.billing_accounts
  FOR EACH ROW EXECUTE FUNCTION public.apply_starter_professional_limit();
REVOKE ALL ON FUNCTION public.apply_starter_professional_limit() FROM PUBLIC, anon, authenticated;

-- An Empire owner may own more than one independent shop. Selecting a unit
-- changes the existing profile context, so current RLS keeps data isolated.
CREATE OR REPLACE FUNCTION public.create_empire_unit(p_slug text, p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  current_shop uuid;
  root_shop uuid;
  new_shop uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Login necessário'; END IF;
  IF p_slug !~ '^[a-z0-9][a-z0-9-]{2,62}$' OR length(trim(p_name)) < 2 THEN
    RAISE EXCEPTION 'Nome ou endereço inválido';
  END IF;
  SELECT barbershop_id INTO current_shop FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND role = 'owner' AND status = 'active';
  IF current_shop IS NULL THEN RAISE EXCEPTION 'Acesso negado'; END IF;
  SELECT COALESCE(billing_root_id, id) INTO root_shop FROM public.barbershops WHERE id = current_shop;
  IF NOT EXISTS (
    SELECT 1 FROM public.billing_accounts
    WHERE barbershop_id = root_shop AND plan_id = 'empire'
      AND status IN ('active', 'trialing') AND current_period_end > now()
  ) THEN RAISE EXCEPTION 'O plano Empire ativo é necessário'; END IF;

  INSERT INTO public.barbershops (slug, name, billing_root_id, billing_required)
    VALUES (p_slug, trim(p_name), root_shop, true) RETURNING id INTO new_shop;
  INSERT INTO public.owner_shops (owner_id, barbershop_id)
    VALUES ((SELECT auth.uid()), new_shop);
  RETURN new_shop;
END $$;

CREATE OR REPLACE FUNCTION public.switch_empire_unit(p_shop_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  current_shop uuid;
  root_shop uuid;
  target_root uuid;
BEGIN
  SELECT barbershop_id INTO current_shop FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND role = 'owner' AND status = 'active';
  IF current_shop IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.owner_shops
    WHERE owner_id = (SELECT auth.uid()) AND barbershop_id = p_shop_id
  ) THEN RAISE EXCEPTION 'Acesso negado'; END IF;

  SELECT COALESCE(billing_root_id, id) INTO root_shop FROM public.barbershops WHERE id = current_shop;
  SELECT COALESCE(billing_root_id, id) INTO target_root FROM public.barbershops WHERE id = p_shop_id;
  IF target_root IS NULL OR root_shop <> target_root THEN RAISE EXCEPTION 'Unidade inválida'; END IF;
  IF p_shop_id <> root_shop AND NOT EXISTS (
    SELECT 1 FROM public.billing_accounts WHERE barbershop_id = root_shop
      AND plan_id = 'empire' AND status IN ('active','trialing')
      AND current_period_end > now()
  ) THEN RAISE EXCEPTION 'O plano Empire ativo é necessário'; END IF;
  UPDATE public.profiles SET barbershop_id = p_shop_id, updated_at = now()
    WHERE id = (SELECT auth.uid());
END $$;

REVOKE ALL ON FUNCTION public.create_empire_unit(text, text), public.switch_empire_unit(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_empire_unit(text, text), public.switch_empire_unit(uuid)
  TO authenticated;

-- A URL parameter or direct database call cannot unlock paid booking features.
CREATE OR REPLACE FUNCTION public.check_booking_plan()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_required boolean;
  v_root uuid;
  v_plan text;
BEGIN
  SELECT billing_required, COALESCE(billing_root_id, id)
    INTO v_required, v_root FROM public.barbershops WHERE id = NEW.barbershop_id;
  IF v_root IS NULL THEN RAISE EXCEPTION 'Barbearia inválida'; END IF;
  IF NOT v_required THEN RETURN NEW; END IF;
  SELECT plan_id INTO v_plan FROM public.billing_accounts
    WHERE barbershop_id = v_root AND status IN ('active','trialing')
      AND current_period_end > now();
  IF v_plan IS NULL THEN RAISE EXCEPTION 'Agenda indisponível: assinatura inativa'; END IF;
  IF v_root <> NEW.barbershop_id AND v_plan <> 'empire' THEN
    RAISE EXCEPTION 'Esta unidade requer o plano Empire';
  END IF;
  IF NEW.is_vip AND v_plan = 'starter' THEN
    RAISE EXCEPTION 'Agendamento VIP requer o plano Pro VIP';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS check_booking_plan_trigger ON public.bookings;
CREATE TRIGGER check_booking_plan_trigger BEFORE INSERT OR UPDATE OF is_vip, barbershop_id
  ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.check_booking_plan();
REVOKE ALL ON FUNCTION public.check_booking_plan() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_vip_lock_plan()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_required boolean;
  v_root uuid;
BEGIN
  IF NOT NEW.only_fixed_clients THEN RETURN NEW; END IF;
  SELECT billing_required, COALESCE(billing_root_id, id)
    INTO v_required, v_root FROM public.barbershops WHERE id = NEW.barbershop_id;
  IF NOT v_required THEN RETURN NEW; END IF;
  IF v_root <> NEW.barbershop_id AND NOT EXISTS (
    SELECT 1 FROM public.billing_accounts WHERE barbershop_id = v_root
      AND plan_id = 'empire' AND status IN ('active','trialing')
      AND current_period_end > now()
  ) THEN RAISE EXCEPTION 'Esta unidade requer o plano Empire'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.billing_accounts WHERE barbershop_id = v_root
      AND plan_id IN ('pro','empire') AND status IN ('active','trialing')
      AND current_period_end > now()
  ) THEN RAISE EXCEPTION 'Agenda VIP requer o plano Pro VIP'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS check_vip_lock_plan_trigger ON public.professionals;
CREATE TRIGGER check_vip_lock_plan_trigger BEFORE INSERT OR UPDATE OF only_fixed_clients, barbershop_id
  ON public.professionals FOR EACH ROW EXECUTE FUNCTION public.check_vip_lock_plan();
REVOKE ALL ON FUNCTION public.check_vip_lock_plan() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_visual_plan()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT OLD.billing_required OR (
    NEW.logo_url IS NOT DISTINCT FROM OLD.logo_url
    AND NEW.banner_url IS NOT DISTINCT FROM OLD.banner_url
    AND NEW.primary_color IS NOT DISTINCT FROM OLD.primary_color
  ) THEN RETURN NEW; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.billing_accounts
    WHERE barbershop_id = COALESCE(OLD.billing_root_id, OLD.id)
      AND plan_id IN ('pro','empire') AND status IN ('active','trialing')
      AND current_period_end > now()
  ) THEN RAISE EXCEPTION 'Identidade visual personalizada requer o plano Pro VIP'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS check_visual_plan_trigger ON public.barbershops;
CREATE TRIGGER check_visual_plan_trigger BEFORE UPDATE OF logo_url, banner_url, primary_color
  ON public.barbershops FOR EACH ROW EXECUTE FUNCTION public.check_visual_plan();
REVOKE ALL ON FUNCTION public.check_visual_plan() FROM PUBLIC, anon, authenticated;
