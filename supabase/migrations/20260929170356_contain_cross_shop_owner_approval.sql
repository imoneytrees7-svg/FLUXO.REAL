-- Emergency containment: owners create independent companies; team access uses invitations.
REVOKE EXECUTE ON FUNCTION public.approve_shop_owner(uuid) FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS profiles_select_scoped ON public.profiles;
CREATE POLICY profiles_select_scoped ON public.profiles FOR SELECT TO authenticated
USING (id = auth.uid() OR (barbershop_id IS NOT NULL AND public.is_shop_member(barbershop_id)));
-- Invitation codes are bearer credentials and must not be globally enumerable.
DROP POLICY IF EXISTS staff_invites_code_lookup ON public.staff_invites;
