-- Legacy operational tables must not be globally readable by signed-in users.
REVOKE ALL ON public.appointments, public.app_settings FROM anon, authenticated;
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT tablename, policyname FROM pg_policies
    WHERE schemaname='public' AND tablename IN ('client_relationships','google_calendar_events')
  LOOP EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename); END LOOP;
END $$;
CREATE POLICY relationships_scoped_read ON public.client_relationships
FOR SELECT TO authenticated USING (
 user_id::text = auth.uid()::text OR EXISTS (
 SELECT 1 FROM public.professionals p WHERE p.id::text = professional_id::text
 AND public.is_shop_member(p.barbershop_id)));
CREATE POLICY relationships_scoped_write ON public.client_relationships
FOR ALL TO authenticated USING (EXISTS (
 SELECT 1 FROM public.professionals p WHERE p.id::text = professional_id::text
 AND public.is_shop_owner(p.barbershop_id)))
WITH CHECK (EXISTS (
 SELECT 1 FROM public.professionals p WHERE p.id::text = professional_id::text
 AND public.is_shop_owner(p.barbershop_id)));
CREATE POLICY legacy_calendar_scoped_read ON public.google_calendar_events
FOR SELECT TO authenticated USING (EXISTS (
 SELECT 1 FROM public.professionals p WHERE p.id::text = professional_id::text
 AND public.is_shop_member(p.barbershop_id)));
-- Legacy event ingestion is server-only.
REVOKE INSERT, UPDATE, DELETE ON public.google_calendar_events FROM anon, authenticated;
