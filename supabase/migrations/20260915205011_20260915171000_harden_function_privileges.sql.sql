/*
# Harden SECURITY DEFINER function privileges

1. Problem
Postgres grants EXECUTE on every new function to PUBLIC by default. The prior
migrations only revoked from `anon`, so anon still reached the privileged
functions through the PUBLIC grant (flagged by the security linter).

2. Changes
- Privileged functions (create_barbershop_for_owner, approve_shop_owner,
  set_profile_status, get_my_barbershop, claim_staff_invite): EXECUTE revoked
  from PUBLIC and anon; granted to authenticated only. Each function still
  guards internally with auth.uid()/ownership checks.
- Membership helpers (is_shop_member, is_shop_owner): revoked from PUBLIC and
  re-granted to anon + authenticated — anon must keep EXECUTE because public
  RLS policies (services, professionals, bookings) evaluate these functions.
- handle_new_user (trigger on auth.users): revoked from all roles; trigger
  execution does not require EXECUTE privileges.

3. Notes
- No data changes; idempotent; safe to re-run.
*/

REVOKE EXECUTE ON FUNCTION public.create_barbershop_for_owner(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_barbershop_for_owner(text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_barbershop_for_owner(text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.approve_shop_owner(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.approve_shop_owner(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.approve_shop_owner(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.set_profile_status(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_profile_status(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_profile_status(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_my_barbershop() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_my_barbershop() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_barbershop() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.claim_staff_invite(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.claim_staff_invite(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.claim_staff_invite(text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_shop_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_shop_member(uuid) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.is_shop_owner(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_shop_owner(uuid) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;