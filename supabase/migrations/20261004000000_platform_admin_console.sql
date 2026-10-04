-- Platform-level administration is separate from barbershop owner/staff roles.
-- The allowlist is keyed to the immutable Supabase Auth user UUID, not metadata.

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admins FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.platform_admins TO authenticated;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins AS pa
    WHERE pa.user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;

DROP POLICY IF EXISTS platform_admins_read_self ON public.platform_admins;
CREATE POLICY platform_admins_read_self ON public.platform_admins
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.platform_admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES auth.users(id),
  action text NOT NULL CHECK (action IN ('approve_user')),
  target_user_id uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_admin_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admin_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.platform_admin_audit TO authenticated;

DROP POLICY IF EXISTS platform_admin_audit_read_self ON public.platform_admin_audit;
CREATE POLICY platform_admin_audit_read_self ON public.platform_admin_audit
  FOR SELECT TO authenticated
  USING (admin_user_id = (SELECT auth.uid()) AND public.is_platform_admin());

CREATE OR REPLACE FUNCTION public.platform_admin_dashboard_data()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT COALESCE((SELECT public.is_platform_admin()), false) THEN
    RAISE EXCEPTION 'Acesso reservado ao administrador da plataforma.' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'stats', jsonb_build_object(
      'companies', (SELECT count(*)::integer FROM public.barbershops),
      'pending_users', (SELECT count(*)::integer FROM public.profiles WHERE status = 'pending'),
      'billing_enabled_companies', (SELECT count(*)::integer FROM public.barbershops WHERE billing_required),
      'subscriptions', (SELECT count(*)::integer FROM public.billing_accounts),
      'active_subscriptions', (SELECT count(*)::integer FROM public.billing_accounts WHERE status IN ('active', 'trialing')),
      'operational_cashflow_month', (
        SELECT COALESCE(sum(ft.amount), 0)::numeric(14,2)
        FROM public.financial_transactions AS ft
        WHERE ft.created_at >= date_trunc('month', now())
          AND ft.created_at < date_trunc('month', now()) + interval '1 month'
      )
    ),
    'cashflow_months', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('month', months.month_start, 'amount', COALESCE(totals.amount, 0)) ORDER BY months.month_start)
      FROM generate_series(
        date_trunc('month', now()) - interval '5 months',
        date_trunc('month', now()),
        interval '1 month'
      ) AS months(month_start)
      LEFT JOIN (
        SELECT date_trunc('month', created_at) AS month_start, sum(amount)::numeric(14,2) AS amount
        FROM public.financial_transactions
        WHERE created_at >= date_trunc('month', now()) - interval '5 months'
          AND created_at < date_trunc('month', now()) + interval '1 month'
        GROUP BY date_trunc('month', created_at)
      ) AS totals ON totals.month_start = months.month_start
    ), '[]'::jsonb),
    'companies', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', b.id,
        'name', b.name,
        'slug', b.slug,
        'created_at', b.created_at,
        'billing_required', b.billing_required,
        'subscription_status', ba.status,
        'plan_id', ba.plan_id,
        'current_period_end', ba.current_period_end
      ) ORDER BY b.created_at DESC)
      FROM public.barbershops AS b
      LEFT JOIN public.billing_accounts AS ba
        ON ba.barbershop_id = COALESCE(b.billing_root_id, b.id)
    ), '[]'::jsonb),
    'pending_users', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', COALESCE(NULLIF(p.full_name, ''), p.email),
        'email', p.email,
        'role', p.role,
        'created_at', p.created_at,
        'barbershop_name', b.name
      ) ORDER BY p.created_at ASC)
      FROM public.profiles AS p
      LEFT JOIN public.barbershops AS b ON b.id = p.barbershop_id
      WHERE p.status = 'pending'
    ), '[]'::jsonb),
    'billing_live', false
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_admin_dashboard_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_admin_dashboard_data() TO authenticated;

CREATE OR REPLACE FUNCTION public.platform_admin_approve_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rows integer;
BEGIN
  IF NOT COALESCE((SELECT public.is_platform_admin()), false) THEN
    RAISE EXCEPTION 'Acesso reservado ao administrador da plataforma.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profiles
  SET status = 'active', approved_at = now(), approved_by = (SELECT auth.uid()), updated_at = now()
  WHERE id = p_user_id AND status = 'pending';

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Usuário não encontrado ou já processado.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.platform_admin_audit (admin_user_id, action, target_user_id)
  VALUES ((SELECT auth.uid()), 'approve_user', p_user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.platform_admin_approve_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_admin_approve_user(uuid) TO authenticated;

-- Bind platform access to the already registered and verified account.
DO $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT u.id INTO v_user_id
  FROM auth.users AS u
  WHERE lower(u.email) = lower('imoneytrees7@gmail.com')
    AND u.email_confirmed_at IS NOT NULL;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'A conta verificada imoneytrees7@gmail.com não foi encontrada.';
  END IF;

  INSERT INTO public.platform_admins (user_id, email)
  VALUES (v_user_id, lower('imoneytrees7@gmail.com'))
  ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email;
END;
$$;
