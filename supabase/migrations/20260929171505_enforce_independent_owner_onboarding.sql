CREATE OR REPLACE FUNCTION public.create_barbershop_for_owner(p_slug text, p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_shop uuid; v_slug text;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Não autenticado'; END IF;
  PERFORM 1 FROM public.profiles WHERE id = (SELECT auth.uid())
    AND barbershop_id IS NULL AND role IN ('owner', 'client')
    AND status IN ('pending', 'active') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conta indisponível para criar uma empresa independente.'; END IF;
  v_slug := lower(btrim(p_slug));
  IF v_slug IS NULL OR v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' THEN
    RAISE EXCEPTION 'Slug inválido (use letras, números e hífen)';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) < 2 OR length(btrim(p_name)) > 120 THEN
    RAISE EXCEPTION 'Informe um nome entre 2 e 120 caracteres.';
  END IF;
  INSERT INTO public.barbershops (slug, name) VALUES (v_slug, btrim(p_name))
    RETURNING id INTO v_shop;
  UPDATE public.profiles SET role = 'owner', status = 'active',
    barbershop_id = v_shop, approved_at = now(), approved_by = NULL
    WHERE id = (SELECT auth.uid());
  RETURN v_shop;
END $function$;
REVOKE EXECUTE ON FUNCTION public.create_barbershop_for_owner(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_barbershop_for_owner(text,text) TO authenticated;
