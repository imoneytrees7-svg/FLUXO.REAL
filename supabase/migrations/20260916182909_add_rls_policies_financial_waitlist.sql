/*
# RLS policies for financial_transactions and waitlist_entries

Both tables are owner-scoped (shop members only).
Uses is_shop_member() helper already defined in the schema.
*/

DROP POLICY IF EXISTS "ft_member_select" ON public.financial_transactions;
CREATE POLICY "ft_member_select" ON public.financial_transactions
  FOR SELECT TO authenticated
  USING (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "ft_member_insert" ON public.financial_transactions;
CREATE POLICY "ft_member_insert" ON public.financial_transactions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "ft_member_update" ON public.financial_transactions;
CREATE POLICY "ft_member_update" ON public.financial_transactions
  FOR UPDATE TO authenticated
  USING (public.is_shop_member(barbershop_id))
  WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "ft_member_delete" ON public.financial_transactions;
CREATE POLICY "ft_member_delete" ON public.financial_transactions
  FOR DELETE TO authenticated
  USING (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "we_member_select" ON public.waitlist_entries;
CREATE POLICY "we_member_select" ON public.waitlist_entries
  FOR SELECT TO authenticated
  USING (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "we_member_insert" ON public.waitlist_entries;
CREATE POLICY "we_member_insert" ON public.waitlist_entries
  FOR INSERT TO authenticated
  WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "we_member_update" ON public.waitlist_entries;
CREATE POLICY "we_member_update" ON public.waitlist_entries
  FOR UPDATE TO authenticated
  USING (public.is_shop_member(barbershop_id))
  WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "we_member_delete" ON public.waitlist_entries;
CREATE POLICY "we_member_delete" ON public.waitlist_entries
  FOR DELETE TO authenticated
  USING (public.is_shop_member(barbershop_id));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND tablename = 'financial_transactions'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.financial_transactions;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND tablename = 'waitlist_entries'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.waitlist_entries;
    END IF;
  END IF;
END $$;
