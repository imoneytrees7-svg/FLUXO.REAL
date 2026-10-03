-- Stage 2: apply only after the server-side public booking endpoints are live
-- and verified. The browser must no longer query tenant tables as anon.

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

DROP POLICY IF EXISTS barbershops_public_select ON public.barbershops;
CREATE POLICY barbershops_member_select ON public.barbershops
  FOR SELECT TO authenticated USING (public.is_shop_member(id));

DROP POLICY IF EXISTS professionals_select_active_or_member ON public.professionals;
CREATE POLICY professionals_member_select ON public.professionals
  FOR SELECT TO authenticated USING (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS services_select_active_or_member ON public.services;
CREATE POLICY services_member_select ON public.services
  FOR SELECT TO authenticated USING (public.is_shop_member(barbershop_id));

-- These SECURITY DEFINER helpers are used by authenticated RLS policies only.
REVOKE EXECUTE ON FUNCTION public.is_shop_member(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_shop_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_shop_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_shop_owner(uuid) TO authenticated;
