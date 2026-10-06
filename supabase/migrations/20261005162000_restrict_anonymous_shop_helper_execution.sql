-- Keep membership helper RPCs unavailable to anonymous callers.
-- Authenticated dashboard access and server-side service_role access remain intact.
REVOKE EXECUTE ON FUNCTION public.is_shop_member(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_shop_member(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_shop_member(uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_shop_owner(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_shop_owner(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_shop_owner(uuid) TO authenticated, service_role;
