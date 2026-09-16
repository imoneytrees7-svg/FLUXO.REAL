DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'waitlist_entries' AND column_name = 'notes'
  ) THEN
    ALTER TABLE public.waitlist_entries ADD COLUMN notes text NOT NULL DEFAULT '';
  END IF;
END $$;
