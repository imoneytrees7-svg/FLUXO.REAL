-- The calendar credential is read exclusively by server code using the service role.
CREATE TABLE IF NOT EXISTS public.google_calendar_connections (
  professional_id uuid PRIMARY KEY REFERENCES public.professionals(id) ON DELETE CASCADE,
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  authorized_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  google_email text NOT NULL,
  refresh_token_ciphertext text NOT NULL,
  calendar_id text NOT NULL DEFAULT 'primary',
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS google_calendar_connections_shop_idx
  ON public.google_calendar_connections (barbershop_id);
CREATE INDEX IF NOT EXISTS google_calendar_connections_authorizer_idx
  ON public.google_calendar_connections (authorized_by);
ALTER TABLE public.google_calendar_connections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.google_calendar_connections FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.google_calendar_connections TO service_role;

-- Anonymous bookings now go through the validated server endpoint.
REVOKE INSERT ON public.bookings FROM anon;
DROP POLICY IF EXISTS "bookings_public_insert" ON public.bookings;
DROP POLICY IF EXISTS "bookings_member_insert" ON public.bookings;
CREATE POLICY "bookings_member_insert" ON public.bookings
FOR INSERT TO authenticated
WITH CHECK (public.is_shop_member(barbershop_id));

-- Serialize reservations for the same professional/day and reject overlaps,
-- including bookings written by another client in a concurrent request.
CREATE SCHEMA IF NOT EXISTS private;
CREATE OR REPLACE FUNCTION private.guard_booking_overlap()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
BEGIN
  IF NEW.professional_id IS NULL OR NEW.status NOT IN ('agendado', 'confirmado') THEN
    RETURN NEW;
  END IF;
  IF NEW.duration_minutes NOT BETWEEN 5 AND 480
      OR NEW.time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Invalid booking interval' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(NEW.professional_id::text || NEW.date_iso::text, 0)
  );
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.professional_id = NEW.professional_id
      AND b.date_iso = NEW.date_iso
      AND b.id IS DISTINCT FROM NEW.id
      AND b.status IN ('agendado', 'confirmado')
      AND b.time::time < NEW.time::time + NEW.duration_minutes * interval '1 minute'
      AND NEW.time::time < b.time::time + b.duration_minutes * interval '1 minute'
  ) THEN
    RAISE EXCEPTION 'Booking slot is no longer available' USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION private.guard_booking_overlap() FROM PUBLIC;
DROP TRIGGER IF EXISTS guard_booking_overlap ON public.bookings;
CREATE TRIGGER guard_booking_overlap
BEFORE INSERT OR UPDATE OF professional_id, date_iso, time, duration_minutes, status
ON public.bookings FOR EACH ROW EXECUTE FUNCTION private.guard_booking_overlap();
