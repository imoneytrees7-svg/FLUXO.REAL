-- Tighten legacy tables: restrict to authenticated only (was anon+authenticated with USING true).
-- These tables lack barbershop_id columns so cannot be scoped by is_shop_member,
-- but the app no longer reads them directly (uses 'bookings' instead).
-- Denying anon access prevents unauthenticated cross-tenant reads.

-- appointments
DROP POLICY IF EXISTS "shared_read_appointments" ON public.appointments;
CREATE POLICY "shared_read_appointments" ON public.appointments
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_appointments" ON public.appointments;
CREATE POLICY "shared_insert_appointments" ON public.appointments
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_appointments" ON public.appointments;
CREATE POLICY "shared_update_appointments" ON public.appointments
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- client_relationships
DROP POLICY IF EXISTS "shared_read_relationships" ON public.client_relationships;
CREATE POLICY "shared_read_relationships" ON public.client_relationships
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_relationships" ON public.client_relationships;
CREATE POLICY "shared_insert_relationships" ON public.client_relationships
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_relationships" ON public.client_relationships;
CREATE POLICY "shared_update_relationships" ON public.client_relationships
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- google_calendar_events
DROP POLICY IF EXISTS "shared_read_google_events" ON public.google_calendar_events;
CREATE POLICY "shared_read_google_events" ON public.google_calendar_events
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_google_events" ON public.google_calendar_events;
CREATE POLICY "shared_insert_google_events" ON public.google_calendar_events
  FOR INSERT TO authenticated WITH CHECK (true);

-- app_settings
DROP POLICY IF EXISTS "shared_read_app_settings" ON public.app_settings;
CREATE POLICY "shared_read_app_settings" ON public.app_settings
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_app_settings" ON public.app_settings;
CREATE POLICY "shared_insert_app_settings" ON public.app_settings
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_app_settings" ON public.app_settings;
CREATE POLICY "shared_update_app_settings" ON public.app_settings
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
