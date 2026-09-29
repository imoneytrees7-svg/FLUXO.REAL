-- Private credentials: only the server's service role may access these tables.
CREATE TABLE IF NOT EXISTS public.whatsapp_connections (
  barbershop_id uuid PRIMARY KEY REFERENCES public.barbershops(id) ON DELETE CASCADE,
  waba_id text NOT NULL,
  phone_number_id text NOT NULL UNIQUE,
  display_phone_number text NOT NULL,
  access_token_ciphertext text NOT NULL,
  template_status text NOT NULL DEFAULT 'PENDING',
  registration_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_connections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_connections FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_connections TO service_role;

CREATE TABLE IF NOT EXISTS public.whatsapp_message_deliveries (
  meta_message_id text PRIMARY KEY,
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'accepted',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_message_deliveries_shop_booking_idx
  ON public.whatsapp_message_deliveries (barbershop_id, booking_id);
ALTER TABLE public.whatsapp_message_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_message_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_message_deliveries TO service_role;
