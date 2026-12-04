ALTER TABLE public.authorized_members
ADD COLUMN last_invited_at timestamptz;

CREATE OR REPLACE FUNCTION public.claim_private_invitation(_email text)
RETURNS TABLE(display_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _name text;
BEGIN
  UPDATE public.authorized_members
  SET last_invited_at = now()
  WHERE email = lower(trim(_email))
    AND (last_invited_at IS NULL OR last_invited_at < now() - interval '15 minutes')
  RETURNING authorized_members.display_name INTO _name;
  IF _name IS NULL THEN RETURN; END IF;
  RETURN QUERY SELECT _name;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_private_invitation(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_private_invitation(text) TO service_role;