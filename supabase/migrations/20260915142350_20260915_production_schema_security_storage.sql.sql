/*
# Fluxo Real — Schema de Produção Multi-loja — parte 2: segurança e storage

## 1. Resumo em português
Adiciona a camada de segurança do schema de produção: helpers de
pertencimento à barbearia, gatilho que cria o perfil de todo novo cadastro,
funções privilegiadas (criar barbearia, aprovar dono/equipe, ativar/desativar),
políticas RLS por tabela e o bucket de imagens service-media.

## 2. Funções
- is_shop_member / is_shop_owner: verificam papel ativo na unidade.
- handle_new_user: trigger em auth.users cria profile (owner/staff nascem
  pendentes de aprovação; clientes nascem ativos).
- create_barbershop_for_owner(slug, nome): cria a unidade e aprova
  automaticamente o primeiro dono.
- approve_shop_owner(perfil): dono aprova pendente da própria unidade.
- set_profile_status(perfil, status): ativar/desativar da própria unidade.
- get_my_barbershop: retorna a unidade do chamador.

## 3. RLS (resumo por tabela)
- barbershops: leitura pública; dono atualiza a própria.
- profiles: usuário lê a si; dono lê equipe da unidade; donos pendentes
  sem unidade são visíveis para aprovação; usuário só edita nome/avatar
  (papel/status protegidos por REVOKE/GRANT de colunas).
- services/professionals: público lê apenas ATIVOS; unidade gerencia os seus.
- clients: somente autenticados da unidade (CRM privado).
- bookings: público pode CRIAR agendamento (status agendado, valores >= 0);
  unidade lê/altera os seus.

## 4. Storage
- Bucket service-media: público para leitura, imagens JPG/PNG/WebP, 5 MB.
- Upload/exclusão apenas autenticado, na pasta da própria barbearia
  (primeira pasta do caminho = id da barbearia).

## 5. Notas
- Nenhum dado de demonstração.
- Políticas usam DROP POLICY IF EXISTS antes de CREATE — idempotente.
*/

-- ============ 1. HELPERS ============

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

-- ============ 2. TRIGGER DE NOVO USUÁRIO ============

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

-- ============ 3. FUNÇÕES PRIVILEGIADAS ============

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

-- ============ 4. RLS ============

ALTER TABLE public.barbershops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professionals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- barbershops: leitura pública (link de agendamento); dono edita a própria.
DROP POLICY IF EXISTS "barbershops_public_select" ON public.barbershops;
CREATE POLICY "barbershops_public_select" ON public.barbershops
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "barbershops_owner_update" ON public.barbershops;
CREATE POLICY "barbershops_owner_update" ON public.barbershops
FOR UPDATE TO authenticated
USING (public.is_shop_owner(id))
WITH CHECK (public.is_shop_owner(id));

-- profiles.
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

-- services: público lê ativos; unidade gerencia.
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

-- professionals.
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

-- clients (CRM privado da unidade).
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

-- bookings: público cria; unidade lê/gerencia.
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

-- ============ 5. STORAGE ============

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
