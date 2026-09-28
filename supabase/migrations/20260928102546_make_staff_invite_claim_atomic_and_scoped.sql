CREATE OR REPLACE FUNCTION public.claim_staff_invite(p_code text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_invite record;
  v_shop_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  PERFORM 1 FROM public.profiles
  WHERE id = auth.uid()
    AND role = 'staff'
    AND status = 'pending'
    AND barbershop_id IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Apenas uma conta de equipe pendente pode aceitar o convite';
  END IF;

  UPDATE public.staff_invites
  SET used_by = auth.uid(), used_at = now()
  WHERE code = upper(btrim(p_code))
    AND used_by IS NULL
    AND expires_at > now()
  RETURNING id, barbershop_id INTO v_invite;

  IF v_invite.id IS NULL THEN
    RAISE EXCEPTION 'Convite inválido ou já utilizado';
  END IF;

  UPDATE public.profiles
  SET role = 'staff',
      status = 'active',
      barbershop_id = v_invite.barbershop_id,
      approved_at = now()
  WHERE id = auth.uid() AND role = 'staff'
    AND status = 'pending' AND barbershop_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conta de equipe indisponível';
  END IF;

  SELECT name INTO v_shop_name
  FROM public.barbershops WHERE id = v_invite.barbershop_id;
  RETURN v_shop_name;
END;
$function$;
