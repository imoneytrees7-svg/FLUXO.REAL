-- One-time password recovery challenges. Raw email addresses, codes and reset
-- tokens are never stored in this table; the server stores HMAC digests.
CREATE TABLE IF NOT EXISTS public.password_recovery_challenges (
  email_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  otp_hash text,
  expires_at timestamptz NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  cooldown_until timestamptz,
  verified_at timestamptz,
  reset_token_hash text,
  reset_token_expires_at timestamptz,
  reset_token_consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.password_recovery_request_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  scope text NOT NULL CHECK (scope IN ('email_request', 'ip_request')),
  subject_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_recovery_request_events_lookup_idx
  ON public.password_recovery_request_events(scope, subject_hash, created_at DESC);

ALTER TABLE public.password_recovery_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_recovery_request_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_recovery_challenges FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.password_recovery_request_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.password_recovery_challenges TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.password_recovery_request_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.password_recovery_request_events_id_seq TO service_role;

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
    AND COALESCE(
      NULLIF(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
      ''
    ) = 'service_role'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.password_recovery_take_limit(
  p_scope text,
  p_subject_hash text,
  p_max_requests integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  IF COALESCE(
    NULLIF(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_scope || ':' || p_subject_hash, 0));
  SELECT pg_catalog.count(*) INTO v_count
    FROM public.password_recovery_request_events
   WHERE scope = p_scope
     AND subject_hash = p_subject_hash
     AND created_at > pg_catalog.now() - interval '1 hour';
  IF v_count >= p_max_requests THEN
    RETURN false;
  END IF;

  INSERT INTO public.password_recovery_request_events(scope, subject_hash)
  VALUES (p_scope, p_subject_hash);
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.password_recovery_reserve_request(
  p_email_hash text,
  p_ip_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cooldown timestamptz;
BEGIN
  IF COALESCE(
    NULLIF(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT cooldown_until INTO v_cooldown
    FROM public.password_recovery_challenges
   WHERE email_hash = p_email_hash;

  IF v_cooldown IS NOT NULL AND v_cooldown > pg_catalog.now() THEN
    RETURN false;
  END IF;

  IF NOT public.password_recovery_take_limit('email_request', p_email_hash, 3) THEN
    RETURN false;
  END IF;

  IF NOT public.password_recovery_take_limit('ip_request', p_ip_hash, 10) THEN
    RETURN false;
  END IF;

  DELETE FROM public.password_recovery_request_events
   WHERE created_at < pg_catalog.now() - interval '24 hours';
  DELETE FROM public.password_recovery_challenges
   WHERE expires_at < pg_catalog.now() - interval '24 hours';
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.password_recovery_verify_code(
  p_email_hash text,
  p_otp_hash text,
  p_reset_token_hash text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_challenge public.password_recovery_challenges%ROWTYPE;
  v_attempts integer;
BEGIN
  IF COALESCE(
    NULLIF(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_challenge
    FROM public.password_recovery_challenges
   WHERE email_hash = p_email_hash
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'invalid';
  END IF;

  IF v_challenge.cooldown_until IS NOT NULL AND v_challenge.cooldown_until > pg_catalog.now() THEN
    RETURN 'cooldown';
  END IF;

  IF v_challenge.otp_hash IS NULL OR v_challenge.expires_at <= pg_catalog.now() THEN
    RETURN 'invalid';
  END IF;

  IF v_challenge.failed_attempts >= 5 THEN
    UPDATE public.password_recovery_challenges
       SET otp_hash = NULL, cooldown_until = pg_catalog.now() + interval '15 minutes', updated_at = pg_catalog.now()
     WHERE email_hash = p_email_hash;
    RETURN 'cooldown';
  END IF;

  IF v_challenge.otp_hash <> p_otp_hash THEN
    v_attempts := v_challenge.failed_attempts + 1;
    UPDATE public.password_recovery_challenges
       SET failed_attempts = v_attempts,
           otp_hash = CASE WHEN v_attempts >= 5 THEN NULL ELSE otp_hash END,
           cooldown_until = CASE WHEN v_attempts >= 5 THEN pg_catalog.now() + interval '15 minutes' ELSE cooldown_until END,
           updated_at = pg_catalog.now()
     WHERE email_hash = p_email_hash;
    RETURN CASE WHEN v_attempts >= 5 THEN 'cooldown' ELSE 'invalid' END;
  END IF;

  UPDATE public.password_recovery_challenges
     SET otp_hash = NULL,
         verified_at = pg_catalog.now(),
         reset_token_hash = p_reset_token_hash,
         reset_token_expires_at = pg_catalog.now() + interval '5 minutes',
         updated_at = pg_catalog.now()
   WHERE email_hash = p_email_hash;
  RETURN 'verified';
END;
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

  SELECT user_id INTO v_user_id
    FROM public.password_recovery_challenges
   WHERE email_hash = p_email_hash
     AND reset_token_hash = p_reset_token_hash
     AND reset_token_expires_at > pg_catalog.now()
     AND reset_token_consumed_at IS NULL
   FOR UPDATE;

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
REVOKE ALL ON FUNCTION public.password_recovery_take_limit(text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.password_recovery_reserve_request(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.password_recovery_verify_code(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.password_recovery_consume_reset_token(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.password_recovery_lookup_user(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.password_recovery_take_limit(text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.password_recovery_reserve_request(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.password_recovery_verify_code(text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.password_recovery_consume_reset_token(text, text) TO service_role;
