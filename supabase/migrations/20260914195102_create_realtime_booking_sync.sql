/*
# Real-time booking sync + Google Calendar integration

1. New Tables
- `appointments`: every booking confirmed on the client screen, read by the admin dashboard in real time.
  - `id` uuid primary key
  - `client_name` text, `client_phone` text (contact collected on the booking flow)
  - `service_id` text, `service_title` text
  - `professional_id` text, `professional_name` text
  - `date_iso` text (YYYY-MM-DD), `time` text (HH:MM)
  - `status` text (agendado | confirmado | concluido | cancelado)
  - `price` numeric, `deposit` numeric
  - `payment_method` text (pix | card)
  - `is_vip` boolean (booking came from a VIP link)
  - `google_event_id` uuid (event created in Google Calendar, when connected)
  - `created_at` timestamptz
- `client_relationships`: permanent VIP binding between a client and a professional.
  - `user_id` text, `professional_id` text
  - `is_fixed_client` boolean default true
  - `created_at` timestamptz
  - unique on (user_id, professional_id)
- `google_calendar_events`: busy intervals synced from the professional's Google Calendar and events created from confirmed bookings.
  - `id` uuid primary key
  - `professional_id` text, `title` text
  - `date_iso` text, `start_time` text, `end_time` text (HH:MM)
  - `source` text ('google' external block | 'fluxo-real' event created by a booking)
  - `created_at` timestamptz
- `app_settings`: key/value store for integration status and the financial snapshot.
  - `key` text primary key, `value` jsonb, `updated_at` timestamptz

2. Security
- RLS enabled on all four tables.
- Policies scoped `TO anon, authenticated` allowing read/insert/update: this is an intentionally shared, single-tenant dataset — the client booking screen and the admin dashboard must see the same rows and the app has no Supabase accounts. No DELETE policies (rows are never removed from the UI).

3. Realtime
- `appointments`, `google_calendar_events`, `client_relationships` and `app_settings` added to the `supabase_realtime` publication so all screens update without reloading.

4. Seeds
- 5 demo appointments for today (existing demo data), the baseline financial snapshot, Google Calendar connection status (connected as navalha.barberia@gmail.com), 3 demo Google Calendar busy intervals and the existing demo client relationships.
*/

CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name text NOT NULL DEFAULT 'Cliente Online',
  client_phone text NOT NULL DEFAULT '',
  service_id text NOT NULL DEFAULT '',
  service_title text NOT NULL,
  professional_id text NOT NULL DEFAULT '',
  professional_name text NOT NULL,
  date_iso text NOT NULL,
  time text NOT NULL,
  status text NOT NULL DEFAULT 'confirmado',
  price numeric NOT NULL DEFAULT 0,
  deposit numeric NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'pix',
  is_vip boolean NOT NULL DEFAULT false,
  google_event_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_relationships (
  user_id text NOT NULL,
  professional_id text NOT NULL,
  is_fixed_client boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_relationships_unique UNIQUE (user_id, professional_id)
);

CREATE TABLE IF NOT EXISTS google_calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id text NOT NULL,
  title text NOT NULL DEFAULT '',
  date_iso text NOT NULL,
  start_time text NOT NULL,
  end_time text NOT NULL,
  source text NOT NULL DEFAULT 'google',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shared_read_appointments" ON appointments;
CREATE POLICY "shared_read_appointments" ON appointments FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_appointments" ON appointments;
CREATE POLICY "shared_insert_appointments" ON appointments FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_appointments" ON appointments;
CREATE POLICY "shared_update_appointments" ON appointments FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "shared_read_relationships" ON client_relationships;
CREATE POLICY "shared_read_relationships" ON client_relationships FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_relationships" ON client_relationships;
CREATE POLICY "shared_insert_relationships" ON client_relationships FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_relationships" ON client_relationships;
CREATE POLICY "shared_update_relationships" ON client_relationships FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "shared_read_google_events" ON google_calendar_events;
CREATE POLICY "shared_read_google_events" ON google_calendar_events FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_google_events" ON google_calendar_events;
CREATE POLICY "shared_insert_google_events" ON google_calendar_events FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_read_app_settings" ON app_settings;
CREATE POLICY "shared_read_app_settings" ON app_settings FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_app_settings" ON app_settings;
CREATE POLICY "shared_insert_app_settings" ON app_settings FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_app_settings" ON app_settings;
CREATE POLICY "shared_update_app_settings" ON app_settings FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'appointments') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE appointments;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'google_calendar_events') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE google_calendar_events;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'client_relationships') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE client_relationships;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'app_settings') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE app_settings;
    END IF;
  END IF;
END $$;

INSERT INTO appointments (client_name, service_title, professional_id, professional_name, date_iso, time, status, price, deposit, payment_method, is_vip)
SELECT * FROM (VALUES
  ('Carlos Mendes', 'Corte + Barba', 'rafael', 'Rafael', to_char(current_date, 'YYYY-MM-DD'), '14:00', 'concluido', 80, 24, 'pix', false),
  ('João Pereira', 'Corte Degradê', 'diego', 'Diego', to_char(current_date, 'YYYY-MM-DD'), '14:30', 'confirmado', 60, 18, 'card', false),
  ('Lucas Ferreira', 'Corte + Sobrancelha', 'rafael', 'Rafael', to_char(current_date, 'YYYY-MM-DD'), '15:00', 'agendado', 70, 21, 'pix', false),
  ('Pedro Santos', 'Barba Completa', 'marcos', 'Marcos', to_char(current_date, 'YYYY-MM-DD'), '15:15', 'agendado', 45, 14, 'pix', false),
  ('André Costa', 'Corte Social', 'diego', 'Diego', to_char(current_date, 'YYYY-MM-DD'), '15:45', 'agendado', 55, 17, 'card', false)
) AS seed
WHERE NOT EXISTS (SELECT 1 FROM appointments);

INSERT INTO app_settings (key, value) VALUES
  ('financial_snapshot', '{"dailyRevenue": 7490, "appointmentsToday": 128, "avgTicket": 62, "profit": 5215}'),
  ('google_calendar', '{"connected": true, "email": "navalha.barberia@gmail.com"}')
ON CONFLICT (key) DO NOTHING;

INSERT INTO google_calendar_events (professional_id, title, date_iso, start_time, end_time, source)
SELECT * FROM (VALUES
  ('rafael', 'Compromisso externo', to_char(current_date, 'YYYY-MM-DD'), '14:00', '15:00', 'google'),
  ('marcos', 'Almoço de negócios', to_char(current_date, 'YYYY-MM-DD'), '10:00', '11:00', 'google'),
  ('diego', 'Ensaio editorial', to_char(current_date + 1, 'YYYY-MM-DD'), '16:00', '17:00', 'google')
) AS seed
WHERE NOT EXISTS (SELECT 1 FROM google_calendar_events WHERE source = 'google');

INSERT INTO client_relationships (user_id, professional_id, is_fixed_client)
SELECT * FROM (VALUES
  ('user-001', 'rafael', true),
  ('user-002', 'marcos', true)
) AS seed
ON CONFLICT (user_id, professional_id) DO NOTHING;
