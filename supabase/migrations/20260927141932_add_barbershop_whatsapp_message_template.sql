-- The existing whatsapp column holds the barbershop contact number.
-- This template contains display text only; no WhatsApp session or credentials are stored.
ALTER TABLE public.barbershops
  ADD COLUMN IF NOT EXISTS whatsapp_message_template text;
