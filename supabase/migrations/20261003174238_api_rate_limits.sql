-- Stage 1: add server-side rate-limit storage before deploying the API routes
-- that depend on it. This migration intentionally preserves anonymous access
-- so the currently deployed public booking flow keeps working during rollout.

CREATE TABLE public.api_rate_limits (
  bucket_key text PRIMARY KEY CHECK (bucket_key ~ '^[0-9a-f]{64}$'),
  hits integer NOT NULL CHECK (hits > 0),
  reset_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX api_rate_limits_reset_at_idx ON public.api_rate_limits (reset_at);
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(
  p_bucket_key text,
  p_window_seconds integer,
  p_max_hits integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_hits integer;
BEGIN
  IF p_bucket_key IS NULL OR p_bucket_key !~ '^[0-9a-f]{64}$'
     OR p_window_seconds < 1 OR p_window_seconds > 86400
     OR p_max_hits < 1 OR p_max_hits > 10000 THEN
    RAISE EXCEPTION 'Invalid rate-limit parameters';
  END IF;

  INSERT INTO public.api_rate_limits AS current_bucket
    (bucket_key, hits, reset_at, updated_at)
  VALUES
    (p_bucket_key, 1, v_now + make_interval(secs => p_window_seconds), v_now)
  ON CONFLICT (bucket_key) DO UPDATE SET
    hits = CASE WHEN current_bucket.reset_at <= v_now THEN 1 ELSE current_bucket.hits + 1 END,
    reset_at = CASE WHEN current_bucket.reset_at <= v_now
      THEN v_now + make_interval(secs => p_window_seconds)
      ELSE current_bucket.reset_at END,
    updated_at = v_now
  RETURNING hits INTO v_hits;

  -- Opportunistic bounded cleanup; the indexed timestamp avoids scanning the
  -- rate-limit history on every request.
  IF random() < 0.01 THEN
    DELETE FROM public.api_rate_limits WHERE updated_at < v_now - interval '48 hours';
  END IF;

  RETURN v_hits <= p_max_hits;
END
$function$;

REVOKE EXECUTE ON FUNCTION public.consume_api_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(text, integer, integer) TO service_role;
