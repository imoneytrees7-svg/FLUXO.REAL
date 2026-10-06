-- Persist only a SHA-256 hash for VIP capability lookup; encrypt the bearer token
-- so the owner dashboard can re-display the same link. The table is server-only.
CREATE TABLE IF NOT EXISTS public.vip_booking_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  professional_id uuid REFERENCES public.professionals(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  token_encrypted text NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS vip_booking_links_active_shop_idx
  ON public.vip_booking_links (barbershop_id)
  WHERE professional_id IS NULL AND revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS vip_booking_links_active_professional_idx
  ON public.vip_booking_links (barbershop_id, professional_id)
  WHERE professional_id IS NOT NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS vip_booking_links_expiry_idx
  ON public.vip_booking_links (expires_at) WHERE revoked_at IS NULL;

ALTER TABLE public.vip_booking_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vip_booking_links FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vip_booking_links TO service_role;
