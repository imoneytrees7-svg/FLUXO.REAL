ALTER TABLE public.services
  ADD COLUMN online_booking_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.services.online_booking_enabled IS
  'Controls visibility on public booking links. Active services with this flag disabled remain available for internal staff-created bookings.';
