-- ============================================================================
-- FLUXO REAL — SCRIPT COMPLETO DO BANCO DE DADOS (consolidado)
-- ============================================================================
-- Recria a estrutura integral do banco em uma base Supabase limpa:
-- tabelas, índices, funções, gatilho de cadastro, RLS, storage e realtime.
-- Consolidado a partir das 7 migrações aplicadas neste projeto.
--
-- IMPORTANTE:
--   1. Rodar em um projeto Supabase NOVO (sem tabelas). Em um projeto já
--      migrado NÃO rode novamente — use as migrações incrementais.
--   2. O script é idempotente (IF NOT EXISTS / DROP POLICY IF EXISTS), mas
--      as políticas herdadas das fases de demonstração já estão no estado
--      final endurecido aqui.
--   3. Nenhum dado de demonstração é inserido — o banco nasce zerado.
-- ============================================================================

-- ============================================================================
-- PARTE 1 — TABELAS
-- ============================================================================

-- Barbearias (multi-loja): cada unidade é isolada por barbershop_id.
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

-- Perfis de usuário (1:1 com auth.users). owner/staff nascem pendentes.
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

-- CRM de clientes: legado (demo) + colunas multi-loja.
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text UNIQUE NOT NULL,
  is_vip boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  barbershop_id uuid REFERENCES public.barbershops(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  birthday date,
  notes text NOT NULL DEFAULT '',
  total_visits integer NOT NULL DEFAULT 0,
  last_visit_at date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Catálogo de serviços por barbearia.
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

-- Profissionais (barbeiros) com agenda semanal e bloqueios em jsonb.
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

-- Agendamentos de produção (multi-loja).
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

-- Convites de equipe: código de uso único, expira em 7 dias.
CREATE TABLE IF NOT EXISTS public.staff_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  used_at timestamptz
);

-- Tabelas legadas (demo) ainda usadas pelo fluxo público atual:
-- agendamentos da tela do cliente, vínculos VIP, eventos do Google Calendar
-- e configurações/chaves da vitrine.
CREATE TABLE IF NOT EXISTS public.appointments (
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
  commission_pct numeric NOT NULL DEFAULT 50,
  commission_amount numeric NOT NULL DEFAULT 0,
  is_vip boolean NOT NULL DEFAULT false,
  google_event_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.client_relationships (
  user_id text NOT NULL,
  professional_id text NOT NULL,
  is_fixed_client boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_relationships_unique UNIQUE (user_id, professional_id)
);

CREATE TABLE IF NOT EXISTS public.google_calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id text NOT NULL,
  title text NOT NULL DEFAULT '',
  date_iso text NOT NULL,
  start_time text NOT NULL,
  end_time text NOT NULL,
  source text NOT NULL DEFAULT 'google',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- PARTE 2 — ÍNDICES
-- ============================================================================

CREATE INDEX IF NOT EXISTS clients_phone_idx ON public.clients (phone);
CREATE INDEX IF NOT EXISTS idx_services_shop_active ON public.services (barbershop_id, active, sort_order);
CREATE INDEX IF NOT EXISTS idx_professionals_shop_active ON public.professionals (barbershop_id, active);
CREATE INDEX IF NOT EXISTS idx_clients_shop_name ON public.clients (barbershop_id, name);
CREATE INDEX IF NOT EXISTS idx_bookings_shop_date ON public.bookings (barbershop_id, date_iso);
CREATE INDEX IF NOT EXISTS idx_bookings_professional_date ON public.bookings (professional_id, date_iso);
CREATE UNIQUE INDEX IF NOT EXISTS idx_barbershops_slug_lower ON public.barbershops (lower(slug));

-- ============================================================================
-- PARTE 3 — HELPERS DE PERTENCIMENTO (SECURITY DEFINER para leitura em RLS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_shop_member(p_shop uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND barbershop_id = p_shop
      AND role IN ('owner', 'staff')
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_shop_owner(p_shop uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND barbershop_id = p_shop
      AND role = 'owner'
      AND status = 'active'
  );
$$;

-- ============================================================================
-- PARTE 4 — GATILHO DE NOVO USUÁRIO (cria o perfil a cada cadastro)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'requested_role', 'client'),
    CASE
      WHEN COALESCE(NEW.raw_user_meta_data ->> 'requested_role', 'client') IN ('owner', 'staff')
      THEN 'pending'
      ELSE 'active'
    END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- PARTE 5 — FUNÇÕES PRIVILEGIADAS (executáveis apenas por autenticados)
-- ============================================================================

-- Cria a barbearia e aprova o primeiro dono automaticamente.
CREATE OR REPLACE FUNCTION public.create_barbershop_for_owner(p_slug text, p_name text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_shop uuid;
  v_slug text;
  v_is_first boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  v_slug := lower(btrim(p_slug));
  IF v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' THEN
    RAISE EXCEPTION 'Slug inválido (use letras, números e hífen)';
  END IF;

  SELECT NOT EXISTS (SELECT 1 FROM public.barbershops) INTO v_is_first;

  INSERT INTO public.barbershops (slug, name)
  VALUES (v_slug, btrim(p_name))
  RETURNING id INTO v_shop;

  UPDATE public.profiles
  SET role = 'owner',
      status = 'active',
      barbershop_id = v_shop,
      approved_at = CASE WHEN v_is_first THEN now() ELSE approved_at END
  WHERE id = auth.uid();

  RETURN v_shop;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_barbershop_for_owner FROM anon;
GRANT EXECUTE ON FUNCTION public.create_barbershop_for_owner TO authenticated;

-- Dono aprova candidato (owner/staff pendente) da própria unidade.
CREATE OR REPLACE FUNCTION public.approve_shop_owner(p_profile uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_my_shop uuid;
  v_target record;
BEGIN
  SELECT barbershop_id INTO v_my_shop FROM public.profiles WHERE id = auth.uid();
  IF v_my_shop IS NULL THEN
    RAISE EXCEPTION 'Você não possui uma barbearia';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_profile;
  IF v_target.id IS NULL THEN
    RAISE EXCEPTION 'Perfil não encontrado';
  END IF;

  IF v_target.role NOT IN ('owner', 'staff') THEN
    RAISE EXCEPTION 'Perfil não é candidato a equipe/dono';
  END IF;

  IF v_target.barbershop_id IS NOT NULL AND v_target.barbershop_id <> v_my_shop THEN
    RAISE EXCEPTION 'Perfil pertence a outra barbearia';
  END IF;

  UPDATE public.profiles
  SET status = 'active',
      barbershop_id = COALESCE(barbershop_id, v_my_shop),
      approved_at = now(),
      approved_by = auth.uid()
  WHERE id = p_profile;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.approve_shop_owner FROM anon;
GRANT EXECUTE ON FUNCTION public.approve_shop_owner TO authenticated;

-- Ativar/desativar um perfil da própria unidade.
CREATE OR REPLACE FUNCTION public.set_profile_status(p_profile uuid, p_status text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_status NOT IN ('active', 'disabled') THEN
    RAISE EXCEPTION 'Status inválido';
  END IF;

  IF NOT public.is_shop_owner((
    SELECT barbershop_id FROM public.profiles WHERE id = p_profile
  )) THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;

  UPDATE public.profiles SET status = p_status WHERE id = p_profile;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_profile_status FROM anon;
GRANT EXECUTE ON FUNCTION public.set_profile_status TO authenticated;

-- Retorna a barbearia do chamador (dono/equipe ativos).
CREATE OR REPLACE FUNCTION public.get_my_barbershop()
RETURNS SETOF public.barbershops
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT * FROM public.barbershops
  WHERE id = (SELECT barbershop_id FROM public.profiles WHERE id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('owner', 'staff') AND status = 'active'
    );
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_barbershop FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_barbershop TO authenticated;

-- Resgate atômico de convite: valida, marca como usado e aprova o convidado.
CREATE OR REPLACE FUNCTION public.claim_staff_invite(p_code text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_invite record;
  v_shop_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  SELECT * INTO v_invite
  FROM public.staff_invites
  WHERE code = upper(btrim(p_code))
    AND used_by IS NULL
    AND expires_at > now()
  LIMIT 1;

  IF v_invite.id IS NULL THEN
    RAISE EXCEPTION 'Convite inválido ou já utilizado';
  END IF;

  UPDATE public.staff_invites
  SET used_by = auth.uid(), used_at = now()
  WHERE id = v_invite.id AND used_by IS NULL;

  UPDATE public.profiles
  SET role = 'staff',
      status = 'active',
      barbershop_id = v_invite.barbershop_id,
      approved_at = now()
  WHERE id = auth.uid();

  SELECT name INTO v_shop_name FROM public.barbershops WHERE id = v_invite.barbershop_id;
  RETURN v_shop_name;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_staff_invite FROM anon;
GRANT EXECUTE ON FUNCTION public.claim_staff_invite TO authenticated;

-- ============================================================================
-- PARTE 6 — ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE public.barbershops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professionals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- ---- barbershops: leitura pública (link de agendamento); dono edita a sua.
DROP POLICY IF EXISTS "barbershops_public_select" ON public.barbershops;
CREATE POLICY "barbershops_public_select" ON public.barbershops
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "barbershops_owner_update" ON public.barbershops;
CREATE POLICY "barbershops_owner_update" ON public.barbershops
FOR UPDATE TO authenticated
USING (public.is_shop_owner(id))
WITH CHECK (public.is_shop_owner(id));

-- ---- profiles: usuário lê a si; equipe lê a unidade; pendentes visíveis
--      para aprovação. Escrita limitada por GRANT de colunas (abaixo).
DROP POLICY IF EXISTS "profiles_select_scoped" ON public.profiles;
CREATE POLICY "profiles_select_scoped" ON public.profiles
FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR (
    role IN ('owner', 'staff')
    AND barbershop_id IS NOT NULL
    AND public.is_shop_member(barbershop_id)
  )
  OR (
    role = 'owner'
    AND status = 'pending'
    AND barbershop_id IS NULL
  )
);

DROP POLICY IF EXISTS "profiles_update_own_safe" ON public.profiles;
CREATE POLICY "profiles_update_own_safe" ON public.profiles
FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (
  id = auth.uid()
  AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  AND status = (SELECT p.status FROM public.profiles p WHERE p.id = auth.uid())
  AND barbershop_id = (SELECT p.barbershop_id FROM public.profiles p WHERE p.id = auth.uid())
);

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, avatar_url) ON public.profiles TO authenticated;

-- ---- services: público lê apenas ativos; unidade gerencia os seus.
DROP POLICY IF EXISTS "services_select_active_or_member" ON public.services;
CREATE POLICY "services_select_active_or_member" ON public.services
FOR SELECT TO anon, authenticated
USING (active = true OR public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "services_member_insert" ON public.services;
CREATE POLICY "services_member_insert" ON public.services
FOR INSERT TO authenticated
WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "services_member_update" ON public.services;
CREATE POLICY "services_member_update" ON public.services
FOR UPDATE TO authenticated
USING (public.is_shop_member(barbershop_id))
WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "services_owner_delete" ON public.services;
CREATE POLICY "services_owner_delete" ON public.services
FOR DELETE TO authenticated
USING (public.is_shop_owner(barbershop_id));

-- ---- professionals: mesmo modelo de services.
DROP POLICY IF EXISTS "professionals_select_active_or_member" ON public.professionals;
CREATE POLICY "professionals_select_active_or_member" ON public.professionals
FOR SELECT TO anon, authenticated
USING (active = true OR public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "professionals_member_insert" ON public.professionals;
CREATE POLICY "professionals_member_insert" ON public.professionals
FOR INSERT TO authenticated
WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "professionals_member_update" ON public.professionals;
CREATE POLICY "professionals_member_update" ON public.professionals
FOR UPDATE TO authenticated
USING (public.is_shop_member(barbershop_id))
WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "professionals_owner_delete" ON public.professionals;
CREATE POLICY "professionals_owner_delete" ON public.professionals
FOR DELETE TO authenticated
USING (public.is_shop_owner(barbershop_id));

-- ---- clients: CRM 100% privado da unidade (sem acesso anônimo).
DROP POLICY IF EXISTS "clients_public_select" ON public.clients;
DROP POLICY IF EXISTS "clients_public_insert" ON public.clients;
DROP POLICY IF EXISTS "clients_public_update" ON public.clients;
DROP POLICY IF EXISTS "clients_public_delete" ON public.clients;

DROP POLICY IF EXISTS "clients_member_select" ON public.clients;
CREATE POLICY "clients_member_select" ON public.clients
FOR SELECT TO authenticated
USING (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "clients_member_insert" ON public.clients;
CREATE POLICY "clients_member_insert" ON public.clients
FOR INSERT TO authenticated
WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "clients_member_update" ON public.clients;
CREATE POLICY "clients_member_update" ON public.clients
FOR UPDATE TO authenticated
USING (public.is_shop_member(barbershop_id))
WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "clients_member_delete" ON public.clients;
CREATE POLICY "clients_member_delete" ON public.clients
FOR DELETE TO authenticated
USING (public.is_shop_member(barbershop_id));

-- ---- bookings: público cria (restrito); unidade lê/gerencia os seus.
DROP POLICY IF EXISTS "bookings_public_insert" ON public.bookings;
CREATE POLICY "bookings_public_insert" ON public.bookings
FOR INSERT TO anon, authenticated
WITH CHECK (
  barbershop_id IS NOT NULL
  AND status = 'agendado'
  AND price >= 0
  AND deposit >= 0
);

DROP POLICY IF EXISTS "bookings_member_select" ON public.bookings;
CREATE POLICY "bookings_member_select" ON public.bookings
FOR SELECT TO authenticated
USING (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "bookings_member_update" ON public.bookings;
CREATE POLICY "bookings_member_update" ON public.bookings
FOR UPDATE TO authenticated
USING (public.is_shop_member(barbershop_id))
WITH CHECK (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "bookings_member_delete" ON public.bookings;
CREATE POLICY "bookings_member_delete" ON public.bookings
FOR DELETE TO authenticated
USING (public.is_shop_member(barbershop_id));

-- ---- staff_invites: unidade lista os seus; convidado consulta código válido.
DROP POLICY IF EXISTS "staff_invites_member_select" ON public.staff_invites;
CREATE POLICY "staff_invites_member_select" ON public.staff_invites
FOR SELECT TO authenticated
USING (public.is_shop_member(barbershop_id));

DROP POLICY IF EXISTS "staff_invites_owner_insert" ON public.staff_invites;
CREATE POLICY "staff_invites_owner_insert" ON public.staff_invites
FOR INSERT TO authenticated
WITH CHECK (
  public.is_shop_owner(barbershop_id)
  AND created_by = auth.uid()
);

DROP POLICY IF EXISTS "staff_invites_code_lookup" ON public.staff_invites;
CREATE POLICY "staff_invites_code_lookup" ON public.staff_invites
FOR SELECT TO authenticated
USING (
  used_by IS NULL
  AND expires_at > now()
);

-- ---- Tabelas legadas (demo): acesso compartilhado anon+authenticated.
--      TEMPORÁRIO — o fluxo público atual ainda grava em `appointments` e
--      lê `app_settings`; a migração para `bookings` encerra este acesso.
DROP POLICY IF EXISTS "shared_read_appointments" ON public.appointments;
CREATE POLICY "shared_read_appointments" ON public.appointments
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_appointments" ON public.appointments;
CREATE POLICY "shared_insert_appointments" ON public.appointments
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_appointments" ON public.appointments;
CREATE POLICY "shared_update_appointments" ON public.appointments
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "shared_read_relationships" ON public.client_relationships;
CREATE POLICY "shared_read_relationships" ON public.client_relationships
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_relationships" ON public.client_relationships;
CREATE POLICY "shared_insert_relationships" ON public.client_relationships
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_relationships" ON public.client_relationships;
CREATE POLICY "shared_update_relationships" ON public.client_relationships
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "shared_read_google_events" ON public.google_calendar_events;
CREATE POLICY "shared_read_google_events" ON public.google_calendar_events
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_google_events" ON public.google_calendar_events;
CREATE POLICY "shared_insert_google_events" ON public.google_calendar_events
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_read_app_settings" ON public.app_settings;
CREATE POLICY "shared_read_app_settings" ON public.app_settings
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "shared_insert_app_settings" ON public.app_settings;
CREATE POLICY "shared_insert_app_settings" ON public.app_settings
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "shared_update_app_settings" ON public.app_settings;
CREATE POLICY "shared_update_app_settings" ON public.app_settings
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- ============================================================================
-- PARTE 7 — STORAGE (bucket de imagens de serviços)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('service-media', 'service-media', true, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS "service-media_public_read" ON storage.objects;
CREATE POLICY "service-media_public_read" ON storage.objects
FOR SELECT TO anon, authenticated
USING (bucket_id = 'service-media');

DROP POLICY IF EXISTS "service-media_member_upload" ON storage.objects;
CREATE POLICY "service-media_member_upload" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'service-media'
  AND EXISTS (
    SELECT 1 FROM public.barbershops b
    WHERE b.id::text = (storage.foldername(name))[1]
      AND public.is_shop_member(b.id)
  )
);

DROP POLICY IF EXISTS "service-media_member_delete" ON storage.objects;
CREATE POLICY "service-media_member_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'service-media'
  AND EXISTS (
    SELECT 1 FROM public.barbershops b
    WHERE b.id::text = (storage.foldername(name))[1]
      AND public.is_shop_member(b.id)
  )
);

-- ============================================================================
-- PARTE 8 — REALTIME (atualização ao vivo das telas)
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'appointments') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'google_calendar_events') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.google_calendar_events;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'client_relationships') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.client_relationships;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'app_settings') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
    END IF;
  END IF;
END $;

-- ============================================================================
-- PARTE 9 — PRIVILÉGIOS DE EXECUÇÃO DAS FUNÇÕES (endurecimento)
-- ============================================================================
-- O Postgres concede EXECUTE ao grupo PUBLIC por padrão. As funções
-- privilegiadas ficam restritas a autenticados; os helpers de leitura
-- permanecem públicos porque as políticas RLS públicas os utilizam
-- (checagem de pertencimento do próprio chamador — sem vazamento de dados).

REVOKE EXECUTE ON FUNCTION public.create_barbershop_for_owner(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_barbershop_for_owner(text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_barbershop_for_owner(text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.approve_shop_owner(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.approve_shop_owner(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.approve_shop_owner(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.set_profile_status(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_profile_status(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_profile_status(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_my_barbershop() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_my_barbershop() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_barbershop() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.claim_staff_invite(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.claim_staff_invite(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.claim_staff_invite(text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_shop_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_shop_member(uuid) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.is_shop_owner(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_shop_owner(uuid) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
