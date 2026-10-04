-- Optional, owner-configured reservation deposit. Disabled by default.
ALTER TABLE public.barbershops
  ADD COLUMN IF NOT EXISTS deposit_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deposit_type text NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS deposit_value numeric(10,2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'barbershops_deposit_type_check'
      AND conrelid = 'public.barbershops'::regclass
  ) THEN
    ALTER TABLE public.barbershops
      ADD CONSTRAINT barbershops_deposit_type_check
      CHECK (deposit_type IN ('fixed', 'percent'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'barbershops_deposit_value_check'
      AND conrelid = 'public.barbershops'::regclass
  ) THEN
    ALTER TABLE public.barbershops
      ADD CONSTRAINT barbershops_deposit_value_check
      CHECK (deposit_value >= 0 AND (deposit_type <> 'percent' OR deposit_value <= 100));
  END IF;
END;
$$;
