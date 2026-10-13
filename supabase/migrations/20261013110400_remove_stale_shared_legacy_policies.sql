-- Remove legacy permissive policies from tables that have already been
-- made server-only. RLS stays enabled; direct anon/authenticated table grants
-- remain revoked by migration 20260929170746.
DROP POLICY IF EXISTS "shared_read_appointments" ON public.appointments;
DROP POLICY IF EXISTS "shared_insert_appointments" ON public.appointments;
DROP POLICY IF EXISTS "shared_update_appointments" ON public.appointments;

DROP POLICY IF EXISTS "shared_read_app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "shared_insert_app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "shared_update_app_settings" ON public.app_settings;
