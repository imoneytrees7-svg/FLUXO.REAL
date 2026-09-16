-- Allow anon (public booking page) to insert clients with barbershop_id
DROP POLICY IF EXISTS "clients_public_insert" ON public.clients;
CREATE POLICY "clients_public_insert" ON public.clients
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- Allow authenticated shop members to read clients (already exists, but ensure)
DROP POLICY IF EXISTS "clients_member_select" ON public.clients;
CREATE POLICY "clients_member_select" ON public.clients
  FOR SELECT TO authenticated
  USING (public.is_shop_member(barbershop_id));
