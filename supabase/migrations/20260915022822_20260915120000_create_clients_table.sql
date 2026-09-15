/*
# Create clients table (CRM VIP)

1. New Tables
- `clients`
  - `id` (uuid, primary key, auto-generated)
  - `name` (text, not null) — client display name
  - `phone` (text, unique, not null) — normalized digits (country code included); business key for the CRM
  - `is_vip` (boolean, not null, default false) — VIP badge flag managed from the CRM screen
  - `created_at` (timestamptz, not null, default now())

2. Indexes
- `clients_phone_idx` on `phone` for fast upsert/lookup by phone.

3. Security
- Enable RLS on `clients`.
- This app has no Supabase sign-in (it uses its own mock session), so every table is
  intentionally shared single-tenant data accessed with the anon key. Policies allow
  anon + authenticated CRUD (same pattern as `appointments` and `app_settings`).
*/

CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text UNIQUE NOT NULL,
  is_vip boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clients_phone_idx ON clients (phone);

ALTER TABLE clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "clients_public_select" ON clients;
CREATE POLICY "clients_public_select" ON clients
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "clients_public_insert" ON clients;
CREATE POLICY "clients_public_insert" ON clients
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "clients_public_update" ON clients;
CREATE POLICY "clients_public_update" ON clients
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "clients_public_delete" ON clients;
CREATE POLICY "clients_public_delete" ON clients
FOR DELETE TO anon, authenticated USING (true);
