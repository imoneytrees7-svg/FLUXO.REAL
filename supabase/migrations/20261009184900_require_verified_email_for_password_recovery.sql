-- Only authenticated accounts with a verified email may receive or complete
-- a password recovery flow. Keep the same role guard and restricted grants.
CREATE OR REPLACE FUNCTION public.password_recovery_lookup_user(p_email text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id
  FROM auth.users AS u
  WHERE pg_catalog.lower(u.email) = pg_catalog.lower(pg_catalog.btrim(p_email))
    AND u.deleted_at IS NULL
    AND u.email_confirmed_at IS NOT NULL
    AND COALESCE(
      NULLIF(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
      ''
    ) = 'service_role'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.password_recovery_consume_reset_token(
  p_email_hash text,
  p_reset_token_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  IF COALESCE(
    NULLIF(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT c.user_id INTO v_user_id
    FROM public.password_recovery_challenges AS c
    JOIN auth.users AS u ON u.id = c.user_id
   WHERE c.email_hash = p_email_hash
     AND c.reset_token_hash = p_reset_token_hash
     AND c.reset_token_expires_at > pg_catalog.now()
     AND c.reset_token_consumed_at IS NULL
     AND u.email_confirmed_at IS NOT NULL
     AND u.deleted_at IS NULL
   FOR UPDATE OF c;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  UPDATE public.password_recovery_challenges
     SET reset_token_consumed_at = pg_catalog.now(), updated_at = pg_catalog.now()
   WHERE email_hash = p_email_hash;
  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.password_recovery_lookup_user(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.password_recovery_consume_reset_token(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.password_recovery_lookup_user(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.password_recovery_consume_reset_token(text, text) TO service_role;
