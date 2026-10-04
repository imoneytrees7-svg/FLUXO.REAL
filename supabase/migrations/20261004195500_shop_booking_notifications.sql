-- Persist booking alerts for the authenticated shop dashboard.
-- Rows are written by a trigger so public and manual bookings are both covered.
CREATE TABLE IF NOT EXISTS public.shop_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'booking_created' CHECK (type = 'booking_created'),
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shop_notifications_unread_idx
  ON public.shop_notifications (barbershop_id, created_at DESC)
  WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS shop_notifications_shop_created_idx
  ON public.shop_notifications (barbershop_id, created_at DESC);

ALTER TABLE public.shop_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shop_notifications FROM anon, authenticated;
GRANT SELECT, UPDATE, INSERT, DELETE ON public.shop_notifications TO service_role;

CREATE SCHEMA IF NOT EXISTS private;
CREATE OR REPLACE FUNCTION private.notify_new_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.shop_notifications (barbershop_id, booking_id, type, title, body)
  VALUES (
    NEW.barbershop_id,
    NEW.id,
    'booking_created',
    'Novo agendamento',
    NEW.client_name || ' • ' || to_char(NEW.date_iso::date, 'DD/MM/YYYY') || ' às ' || NEW.time
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- An alert failure must never prevent a customer from booking.
  RAISE WARNING 'Could not create shop notification for booking %', NEW.id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.notify_new_booking() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_new_booking ON public.bookings;
CREATE TRIGGER notify_new_booking
AFTER INSERT ON public.bookings
FOR EACH ROW EXECUTE FUNCTION private.notify_new_booking();
