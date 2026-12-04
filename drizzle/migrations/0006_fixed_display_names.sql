-- Los nombres son fijos: se toman siempre de authorized_members,
-- sea cual sea el nombre que envíe la app.
CREATE OR REPLACE FUNCTION public.enforce_member_display_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _name text;
BEGIN
  SELECT allowed.display_name INTO _name
  FROM public.authorized_members allowed
  JOIN auth.users account ON lower(account.email) = allowed.email
  WHERE account.id = NEW.id;
  IF _name IS NOT NULL THEN NEW.display_name := _name; END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.enforce_member_display_name() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_enforce_display_name
BEFORE INSERT OR UPDATE OF display_name ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.enforce_member_display_name();

-- Corrige los perfiles que ya existen.
UPDATE public.profiles p
SET display_name = allowed.display_name
FROM public.authorized_members allowed
JOIN auth.users account ON lower(account.email) = allowed.email
WHERE account.id = p.id AND p.display_name IS DISTINCT FROM allowed.display_name;
