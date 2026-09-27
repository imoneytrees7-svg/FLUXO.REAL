-- An expiry supplied by Meta belongs to the individual shop's encrypted business token.
-- NULL preserves compatibility for tokens where Meta omits expires_in.
ALTER TABLE public.whatsapp_connections
  ADD COLUMN IF NOT EXISTS token_expires_at timestamptz;
