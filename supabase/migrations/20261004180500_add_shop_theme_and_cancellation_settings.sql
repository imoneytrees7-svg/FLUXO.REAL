-- Store dashboard appearance and cancellation policy per barbershop.
-- Existing shops retain the current Fluxo Real palette and 3-hour default.
ALTER TABLE public.barbershops
  ADD COLUMN IF NOT EXISTS background_color text NOT NULL DEFAULT '#1C1917',
  ADD COLUMN IF NOT EXISTS cancellation_window_hours integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS cancellation_fee_percent integer NOT NULL DEFAULT 50;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'barbershops_background_color_hex_check'
      AND conrelid = 'public.barbershops'::regclass
  ) THEN
    ALTER TABLE public.barbershops
      ADD CONSTRAINT barbershops_background_color_hex_check
      CHECK (background_color ~ '^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'barbershops_cancellation_window_hours_check'
      AND conrelid = 'public.barbershops'::regclass
  ) THEN
    ALTER TABLE public.barbershops
      ADD CONSTRAINT barbershops_cancellation_window_hours_check
      CHECK (cancellation_window_hours BETWEEN 0 AND 24);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'barbershops_cancellation_fee_percent_check'
      AND conrelid = 'public.barbershops'::regclass
  ) THEN
    ALTER TABLE public.barbershops
      ADD CONSTRAINT barbershops_cancellation_fee_percent_check
      CHECK (cancellation_fee_percent BETWEEN 0 AND 100);
  END IF;
END;
$$;
