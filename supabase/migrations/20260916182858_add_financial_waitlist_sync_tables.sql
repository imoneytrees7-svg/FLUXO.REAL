/*
# Add financial_transactions, waitlist_entries tables and sync columns

## New tables:
- financial_transactions: records completed payments
- waitlist_entries: real waitlist queue with payment tracking

## Modified tables:
- bookings: add google_event_id (text) and source (text default 'agendamento_direto')
- google_calendar_events: add barbershop_id (uuid FK) and sync_direction (text default 'outbound')

## Indexes for 90-day default query window and waitlist ordering.
*/

CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  client_name text NOT NULL DEFAULT '',
  service_title text NOT NULL DEFAULT '',
  professional_name text NOT NULL DEFAULT '',
  amount numeric(10,2) NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'local',
  source text NOT NULL DEFAULT 'agendamento_direto',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.waitlist_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  client_name text NOT NULL DEFAULT '',
  client_phone text NOT NULL DEFAULT '',
  service_title text NOT NULL DEFAULT '',
  professional_name text,
  status text NOT NULL DEFAULT 'na_fila',
  payment_method text,
  amount numeric(10,2) NOT NULL DEFAULT 0,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.waitlist_entries ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'google_event_id'
  ) THEN
    ALTER TABLE public.bookings ADD COLUMN google_event_id text;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'source'
  ) THEN
    ALTER TABLE public.bookings ADD COLUMN source text NOT NULL DEFAULT 'agendamento_direto';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'google_calendar_events' AND column_name = 'barbershop_id'
  ) THEN
    ALTER TABLE public.google_calendar_events ADD COLUMN barbershop_id uuid REFERENCES public.barbershops(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'google_calendar_events' AND column_name = 'sync_direction'
  ) THEN
    ALTER TABLE public.google_calendar_events ADD COLUMN sync_direction text NOT NULL DEFAULT 'outbound';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ft_shop_created
  ON public.financial_transactions (barbershop_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_we_shop_position
  ON public.waitlist_entries (barbershop_id, position);

CREATE INDEX IF NOT EXISTS idx_bookings_shop_created
  ON public.bookings (barbershop_id, created_at DESC);
