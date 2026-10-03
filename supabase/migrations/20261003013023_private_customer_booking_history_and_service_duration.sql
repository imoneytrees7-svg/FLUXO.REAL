CREATE TABLE public.booking_customer_accounts (
 booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_customer_accounts_user_created_idx ON public.booking_customer_accounts(user_id, created_at DESC);
ALTER TABLE public.booking_customer_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_customer_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.booking_customer_accounts TO service_role;
COMMENT ON TABLE public.booking_customer_accounts IS 'Server-only binding of a booking to its verified authenticated creator. Never match by name or unverified phone.';
ALTER TABLE public.services DROP CONSTRAINT services_duration_minutes_check;
ALTER TABLE public.services ADD CONSTRAINT services_duration_minutes_check CHECK (duration_minutes >= 5);
