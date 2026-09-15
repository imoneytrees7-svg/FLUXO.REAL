/*
# Fluxo Real — Convites de equipe (staff_invites)

## 1. Resumo em português
Cria a tabela de convites para que o dono possa convidar barbeiros da equipe:
um código de convite é gerado no painel, compartilhado e resgatado no cadastro.
Cada convite é de uso único e expira em 7 dias.

## 2. Tabela nova
- `staff_invites`: código (único), barbearia de destino, quem criou,
  datas de criação/expiração, quem usou e quando.

## 3. Segurança (RLS)
- Dono/equipe ativos da unidade podem CRIAR convites para a própria barbearia
  e LER os convites existentes dela (para listar/revogar).
- O resgate pelo convidado acontece em duas etapas: leitura do código pelo
  convidado (SELECT público validando não usado/não expirado) e o vínculo
  definitivo (claim) via função SECURITY DEFINER `claim_staff_invite`, que
  valida expiração e aprova o perfil do convidado como staff da unidade.

## 4. Função nova
- `claim_staff_invite(codigo)`: chamada pelo convidado autenticado. Verifica
  se o convite é válido (não usado, não expirado), marca como usado e aprova
  o perfil do chamador como staff da barbearia do convite — tudo em uma
  única operação atômica.

## 5. Notas
- Idempotente; sem dados de demonstração.
*/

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

ALTER TABLE public.staff_invites ENABLE ROW LEVEL SECURITY;

-- Owner/staff ativos criam e leem convites da própria unidade.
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

-- Convidado consulta um código específico antes do claim.
DROP POLICY IF EXISTS "staff_invites_code_lookup" ON public.staff_invites;
CREATE POLICY "staff_invites_code_lookup" ON public.staff_invites
FOR SELECT TO authenticated
USING (
  used_by IS NULL
  AND expires_at > now()
);

-- Resgate atômico: valida, marca como usado e aprova o convidado.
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
