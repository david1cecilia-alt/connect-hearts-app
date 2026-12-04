CREATE TABLE public.authorized_members (
  email text PRIMARY KEY CHECK (email = lower(trim(email))),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 40),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.authorized_members TO service_role;
ALTER TABLE public.authorized_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.couple_join_attempts (
  user_id uuid PRIMARY KEY,
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  last_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz
);
GRANT ALL ON public.couple_join_attempts TO service_role;
ALTER TABLE public.couple_join_attempts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.couples
ADD COLUMN invite_active boolean NOT NULL DEFAULT true,
ADD COLUMN invite_expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days');

CREATE OR REPLACE FUNCTION public.is_authorized_member(_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.authorized_members allowed
    JOIN auth.users account ON lower(account.email) = allowed.email
    WHERE account.id = _user_id
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_authorized_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_authorized_member(uuid) TO authenticated, service_role;

ALTER POLICY "Profiles visible within couple" ON public.profiles
USING (public.is_authorized_member() AND (id = auth.uid() OR public.shares_couple(id)));
ALTER POLICY "Users create own profile" ON public.profiles
WITH CHECK (id = auth.uid() AND public.is_authorized_member());
ALTER POLICY "Users update own profile" ON public.profiles
USING (id = auth.uid() AND public.is_authorized_member())
WITH CHECK (id = auth.uid() AND public.is_authorized_member());

CREATE OR REPLACE FUNCTION public.create_couple(_name text DEFAULT 'Nuestro espacio')
RETURNS TABLE(couple_id uuid, invite_code text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _id uuid; _code text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_authorized_member(auth.uid()) THEN
    RAISE EXCEPTION 'This account is not authorized';
  END IF;
  IF EXISTS (SELECT 1 FROM public.couple_members WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You already belong to a couple';
  END IF;
  IF EXISTS (SELECT 1 FROM public.couples) THEN
    RAISE EXCEPTION 'The private space has already been created';
  END IF;
  LOOP
    _code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.couples WHERE couples.invite_code = _code);
  END LOOP;
  INSERT INTO public.couples(name, invite_code, created_by)
  VALUES (left(coalesce(nullif(trim(_name), ''), 'Nuestro espacio'), 80), _code, auth.uid())
  RETURNING id INTO _id;
  INSERT INTO public.couple_members(couple_id, user_id) VALUES (_id, auth.uid());
  RETURN QUERY SELECT _id, _code;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_couple(_invite_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _couple_id uuid; _count integer; _attempts integer; _locked_until timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_authorized_member(auth.uid()) THEN
    RAISE EXCEPTION 'This account is not authorized';
  END IF;
  IF EXISTS (SELECT 1 FROM public.couple_members WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You already belong to a couple';
  END IF;

  SELECT failed_attempts, locked_until INTO _attempts, _locked_until
  FROM public.couple_join_attempts WHERE user_id = auth.uid();
  IF _locked_until IS NOT NULL AND _locked_until > now() THEN RETURN NULL; END IF;

  SELECT id INTO _couple_id FROM public.couples
  WHERE invite_code = upper(trim(_invite_code))
    AND invite_active
    AND invite_expires_at > now()
  FOR UPDATE;

  IF _couple_id IS NULL THEN
    INSERT INTO public.couple_join_attempts(user_id, failed_attempts, last_attempt_at, locked_until)
    VALUES (auth.uid(), 1, now(), NULL)
    ON CONFLICT (user_id) DO UPDATE SET
      failed_attempts = CASE
        WHEN public.couple_join_attempts.last_attempt_at < now() - interval '15 minutes' THEN 1
        ELSE LEAST(public.couple_join_attempts.failed_attempts + 1, 5)
      END,
      last_attempt_at = now(),
      locked_until = CASE
        WHEN public.couple_join_attempts.last_attempt_at >= now() - interval '15 minutes'
          AND public.couple_join_attempts.failed_attempts >= 4
        THEN now() + interval '15 minutes'
        ELSE NULL
      END;
    RETURN NULL;
  END IF;

  SELECT count(*) INTO _count FROM public.couple_members WHERE couple_id = _couple_id;
  IF _count >= 2 THEN RETURN NULL; END IF;

  INSERT INTO public.couple_members(couple_id, user_id) VALUES (_couple_id, auth.uid());
  UPDATE public.couples SET invite_active = false WHERE id = _couple_id;
  DELETE FROM public.couple_join_attempts WHERE user_id = auth.uid();
  RETURN _couple_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_couple(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.join_couple(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_couple(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_couple(text) TO authenticated, service_role;