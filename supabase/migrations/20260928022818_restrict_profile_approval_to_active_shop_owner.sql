CREATE OR REPLACE FUNCTION public.approve_shop_owner(p_profile uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_my_shop uuid;
  v_target public.profiles%ROWTYPE;
BEGIN
  SELECT barbershop_id INTO v_my_shop
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_my_shop IS NULL OR NOT public.is_shop_owner(v_my_shop) THEN
    RAISE EXCEPTION 'Apenas o proprietário ativo pode aprovar perfis';
  END IF;

  SELECT * INTO v_target
  FROM public.profiles
  WHERE id = p_profile;

  IF v_target.id IS NULL OR v_target.role NOT IN ('owner', 'staff')
     OR v_target.status <> 'pending' THEN
    RAISE EXCEPTION 'Perfil pendente não encontrado';
  END IF;

  IF v_target.barbershop_id IS NOT NULL
     AND v_target.barbershop_id <> v_my_shop THEN
    RAISE EXCEPTION 'Perfil pertence a outra barbearia';
  END IF;

  UPDATE public.profiles
  SET status = 'active',
      barbershop_id = COALESCE(barbershop_id, v_my_shop),
      approved_at = now(),
      approved_by = auth.uid()
  WHERE id = p_profile AND status = 'pending';
END;
$function$;
