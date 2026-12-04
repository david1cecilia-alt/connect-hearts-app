CREATE TYPE public.character_id AS ENUM ('mimo', 'luma', 'pipo', 'nube', 'tano', 'flora');
CREATE TYPE public.mood_id AS ENUM ('happy', 'good', 'calm', 'tired', 'sad', 'angry', 'sick', 'busy');
CREATE TYPE public.alert_kind AS ENUM ('need_you');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  display_name text NOT NULL DEFAULT 'Mi amor' CHECK (char_length(display_name) BETWEEN 1 AND 40),
  character public.character_id NOT NULL DEFAULT 'mimo',
  mood public.mood_id NOT NULL DEFAULT 'good',
  mood_changed_at timestamptz NOT NULL DEFAULT now(),
  notifications_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.couples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Nuestro espacio' CHECK (char_length(name) BETWEEN 1 AND 80),
  invite_code text NOT NULL UNIQUE CHECK (invite_code ~ '^[A-Z0-9]{8}$'),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.couples TO authenticated;
GRANT ALL ON public.couples TO service_role;
ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.couple_members (
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (couple_id, user_id),
  UNIQUE (user_id)
);
GRANT SELECT ON public.couple_members TO authenticated;
GRANT ALL ON public.couple_members TO service_role;
ALTER TABLE public.couple_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.mood_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  mood public.mood_id NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.mood_history TO authenticated;
GRANT ALL ON public.mood_history TO service_role;
ALTER TABLE public.mood_history ENABLE ROW LEVEL SECURITY;
CREATE INDEX mood_history_couple_created_idx ON public.mood_history(couple_id, created_at DESC);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 4000),
  attachment_url text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX messages_couple_created_idx ON public.messages(couple_id, created_at);

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  starts_at timestamptz NOT NULL,
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 10080),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 2000),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE INDEX events_couple_starts_idx ON public.events(couple_id, starts_at);

CREATE TABLE public.alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  kind public.alert_kind NOT NULL DEFAULT 'need_you',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sender_id <> recipient_id)
);
GRANT SELECT, INSERT, UPDATE ON public.alerts TO authenticated;
GRANT ALL ON public.alerts TO service_role;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
CREATE INDEX alerts_recipient_created_idx ON public.alerts(recipient_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.is_couple_member(_couple_id uuid, _user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.couple_members
    WHERE couple_id = _couple_id AND user_id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.shares_couple(_other_user_id uuid, _user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.couple_members mine
    JOIN public.couple_members theirs ON theirs.couple_id = mine.couple_id
    WHERE mine.user_id = _user_id AND theirs.user_id = _other_user_id
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_couple_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_couple(uuid, uuid) TO authenticated;

CREATE POLICY "Profiles visible within couple" ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid() OR public.shares_couple(id));
CREATE POLICY "Users create own profile" ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (id = auth.uid());
CREATE POLICY "Users update own profile" ON public.profiles
FOR UPDATE TO authenticated
USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "Members view couple" ON public.couples
FOR SELECT TO authenticated
USING (public.is_couple_member(id));
CREATE POLICY "Members view memberships" ON public.couple_members
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_couple_member(couple_id));

CREATE POLICY "Members view mood history" ON public.mood_history
FOR SELECT TO authenticated USING (public.is_couple_member(couple_id));
CREATE POLICY "Users add own mood history" ON public.mood_history
FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND public.is_couple_member(couple_id));

CREATE POLICY "Members view messages" ON public.messages
FOR SELECT TO authenticated USING (public.is_couple_member(couple_id));
CREATE POLICY "Members send messages" ON public.messages
FOR INSERT TO authenticated
WITH CHECK (author_id = auth.uid() AND public.is_couple_member(couple_id));
CREATE POLICY "Recipient marks messages read" ON public.messages
FOR UPDATE TO authenticated
USING (author_id <> auth.uid() AND public.is_couple_member(couple_id))
WITH CHECK (author_id <> auth.uid() AND public.is_couple_member(couple_id));

CREATE POLICY "Members view events" ON public.events
FOR SELECT TO authenticated USING (public.is_couple_member(couple_id));
CREATE POLICY "Members create events" ON public.events
FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid() AND public.is_couple_member(couple_id));
CREATE POLICY "Members update events" ON public.events
FOR UPDATE TO authenticated
USING (public.is_couple_member(couple_id)) WITH CHECK (public.is_couple_member(couple_id));
CREATE POLICY "Members delete events" ON public.events
FOR DELETE TO authenticated USING (public.is_couple_member(couple_id));

CREATE POLICY "Members view alerts" ON public.alerts
FOR SELECT TO authenticated
USING (public.is_couple_member(couple_id) AND (sender_id = auth.uid() OR recipient_id = auth.uid()));
CREATE POLICY "Members send alerts" ON public.alerts
FOR INSERT TO authenticated
WITH CHECK (sender_id = auth.uid() AND public.is_couple_member(couple_id) AND public.shares_couple(recipient_id));
CREATE POLICY "Recipients mark alerts read" ON public.alerts
FOR UPDATE TO authenticated
USING (recipient_id = auth.uid()) WITH CHECK (recipient_id = auth.uid());

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER profiles_touch_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER events_touch_updated_at BEFORE UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.record_mood_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _couple_id uuid;
BEGIN
  IF NEW.mood IS DISTINCT FROM OLD.mood THEN
    SELECT couple_id INTO _couple_id FROM public.couple_members WHERE user_id = NEW.id;
    IF _couple_id IS NOT NULL THEN
      INSERT INTO public.mood_history(couple_id, user_id, mood)
      VALUES (_couple_id, NEW.id, NEW.mood);
    END IF;
    NEW.mood_changed_at = now();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER profiles_record_mood BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.record_mood_change();

CREATE OR REPLACE FUNCTION public.create_couple(_name text DEFAULT 'Nuestro espacio')
RETURNS TABLE(couple_id uuid, invite_code text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _code text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF EXISTS (SELECT 1 FROM public.couple_members WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You already belong to a couple';
  END IF;
  LOOP
    _code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.couples WHERE couples.invite_code = _code);
  END LOOP;
  INSERT INTO public.couples(name, invite_code, created_by)
  VALUES (left(coalesce(nullif(trim(_name), ''), 'Nuestro espacio'), 80), _code, auth.uid()) RETURNING id INTO _id;
  INSERT INTO public.couple_members(couple_id, user_id) VALUES (_id, auth.uid());
  RETURN QUERY SELECT _id, _code;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_couple(_invite_code text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _couple_id uuid; _count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF EXISTS (SELECT 1 FROM public.couple_members WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You already belong to a couple';
  END IF;
  SELECT id INTO _couple_id FROM public.couples
  WHERE invite_code = upper(trim(_invite_code)) FOR UPDATE;
  IF _couple_id IS NULL THEN RAISE EXCEPTION 'Invalid invitation code'; END IF;
  SELECT count(*) INTO _count FROM public.couple_members WHERE couple_id = _couple_id;
  IF _count >= 2 THEN RAISE EXCEPTION 'This couple already has two members'; END IF;
  INSERT INTO public.couple_members(couple_id, user_id) VALUES (_couple_id, auth.uid());
  RETURN _couple_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.create_couple(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_couple(text) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.couple_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.events;
ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
