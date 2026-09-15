/*
# Fluxo Real — Schema de Produção Multi-loja (zerado) — parte 1: tabelas

## 1. Resumo em português
Cria a estrutura definitiva de banco do Fluxo Real para produção, sem nenhum
dado de demonstração. Tabelas próprias para barbearias, usuários, serviços,
profissionais e agendamentos, com isolamento por barbearia. Preparado para
escalar de 1 para N barbearias sem reescrita.

## 2. Tabelas criadas/alteradas
- `barbershops` (nova): slug único (link público), nome, logo, banner, cores,
  endereço, contatos, horário de funcionamento.
- `profiles` (nova): perfis ligados ao login (auth.users). Papéis owner/staff/
  client; status pending/active/disabled; barbershop_id; aprovação.
- `services` (nova): catálogo por barbearia com image_url, comissão, ordem.
- `professionals` (nova): barbeiros com agenda semanal (jsonb) e bloqueios.
- `bookings` (nova): agendamentos por barbearia com status, valores, comissão.
- `clients` (existente, VAZIA): apenas ADIÇÃO de colunas para virar CRM
  (barbershop_id, email, birthday, notes, total_visits, last_visit_at,
  updated_at). Nenhuma coluna foi removida ou renomeada.

## 3. Índices
Slug único case-insensitive; consultas por unidade+status e data.

## 4. Notas
- Sem INSERT de dados de demonstração.
- Idempotente (IF NOT EXISTS) — seguro reexecutar.
*/

-- ============ 1. TABELAS NOVAS ============

CREATE TABLE IF NOT EXISTS public.barbershops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  logo_url text,
  banner_url text,
  primary_color text NOT NULL DEFAULT '#b8873b',
  accent_color text NOT NULL DEFAULT '#d4a853',
  address text,
  city text,
  phone text,
  whatsapp text,
  instagram text,
  opening_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'client'
    CHECK (role IN ('owner', 'staff', 'client')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'disabled')),
  barbershop_id uuid REFERENCES public.barbershops(id) ON DELETE SET NULL,
  avatar_url text,
  approved_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Corte',
  duration_minutes integer NOT NULL DEFAULT 45
    CHECK (duration_minutes BETWEEN 5 AND 480),
  price numeric(10,2) NOT NULL DEFAULT 0
    CHECK (price >= 0),
  commission_pct integer NOT NULL DEFAULT 50
    CHECK (commission_pct BETWEEN 0 AND 100),
  image_url text,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.professionals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  name text NOT NULL,
  specialty text NOT NULL DEFAULT '',
  photo_url text,
  email text,
  active boolean NOT NULL DEFAULT true,
  slot_minutes integer NOT NULL DEFAULT 30
    CHECK (slot_minutes BETWEEN 5 AND 120),
  only_fixed_clients boolean NOT NULL DEFAULT false,
  schedule jsonb NOT NULL DEFAULT '{}'::jsonb,
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  professional_id uuid REFERENCES public.professionals(id) ON DELETE SET NULL,
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  client_name text NOT NULL,
  client_phone text NOT NULL DEFAULT '',
  date_iso date NOT NULL,
  time text NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 45,
  status text NOT NULL DEFAULT 'agendado'
    CHECK (status IN ('agendado', 'confirmado', 'concluido', 'cancelado', 'faltou')),
  price numeric(10,2) NOT NULL DEFAULT 0,
  deposit numeric(10,2) NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT '',
  commission_pct integer NOT NULL DEFAULT 50,
  commission_amount numeric(10,2) NOT NULL DEFAULT 0,
  is_vip boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  google_event_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ 2. CLIENTS: adicionar colunas de CRM (tabela existente e vazia) ============

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS barbershop_id uuid REFERENCES public.barbershops(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS birthday date,
  ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS total_visits integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_visit_at date,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- ============ 3. ÍNDICES ============

CREATE INDEX IF NOT EXISTS idx_services_shop_active ON public.services (barbershop_id, active, sort_order);
CREATE INDEX IF NOT EXISTS idx_professionals_shop_active ON public.professionals (barbershop_id, active);
CREATE INDEX IF NOT EXISTS idx_clients_shop_name ON public.clients (barbershop_id, name);
CREATE INDEX IF NOT EXISTS idx_bookings_shop_date ON public.bookings (barbershop_id, date_iso);
CREATE INDEX IF NOT EXISTS idx_bookings_professional_date ON public.bookings (professional_id, date_iso);
CREATE UNIQUE INDEX IF NOT EXISTS idx_barbershops_slug_lower ON public.barbershops (lower(slug));
