-- Fechas especiales (se repiten cada año) y notificaciones push.
-- Los secretos (URL de la función y clave del webhook) NO están aquí:
-- se guardan aparte en Supabase Vault con los nombres
-- 'push_function_url' y 'push_webhook_secret'.

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- ---------------------------------------------------------------
-- Fechas especiales
-- ---------------------------------------------------------------
CREATE TYPE public.special_date_kind AS ENUM ('birthday', 'anniversary', 'other');

CREATE TABLE public.special_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  kind public.special_date_kind NOT NULL DEFAULT 'other',
  month smallint NOT NULL CHECK (month BETWEEN 1 AND 12),
  day smallint NOT NULL CHECK (
    day BETWEEN 1 AND CASE
      WHEN month = 2 THEN 29
      WHEN month IN (4, 6, 9, 11) THEN 30
      ELSE 31
    END
  ),
  year smallint CHECK (year IS NULL OR year BETWEEN 1900 AND 2100),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.special_dates TO authenticated;
GRANT ALL ON public.special_dates TO service_role;
ALTER TABLE public.special_dates ENABLE ROW LEVEL SECURITY;
CREATE INDEX special_dates_couple_idx ON public.special_dates(couple_id, month, day);

CREATE POLICY "Members view special dates" ON public.special_dates
FOR SELECT TO authenticated USING (public.is_couple_member(couple_id));
CREATE POLICY "Members create special dates" ON public.special_dates
FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid() AND public.is_couple_member(couple_id));
CREATE POLICY "Members update special dates" ON public.special_dates
FOR UPDATE TO authenticated
USING (public.is_couple_member(couple_id)) WITH CHECK (public.is_couple_member(couple_id));
CREATE POLICY "Members delete special dates" ON public.special_dates
FOR DELETE TO authenticated USING (public.is_couple_member(couple_id));

ALTER PUBLICATION supabase_realtime ADD TABLE public.special_dates;

-- ---------------------------------------------------------------
-- Suscripciones push (una por dispositivo)
-- ---------------------------------------------------------------
CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL UNIQUE CHECK (char_length(endpoint) <= 1000),
  p256dh text NOT NULL CHECK (char_length(p256dh) <= 200),
  auth text NOT NULL CHECK (char_length(auth) <= 100),
  user_agent text CHECK (user_agent IS NULL OR char_length(user_agent) <= 400),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE INDEX push_subscriptions_user_idx ON public.push_subscriptions(user_id);

CREATE POLICY "Users view own push subscriptions" ON public.push_subscriptions
FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users delete own push subscriptions" ON public.push_subscriptions
FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Guarda la suscripción de este dispositivo para el usuario actual.
-- Si el mismo navegador estaba suscrito con la otra cuenta, pasa a esta.
CREATE OR REPLACE FUNCTION public.save_push_subscription(
  _endpoint text,
  _p256dh text,
  _auth text,
  _user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_authorized_member(auth.uid()) THEN
    RAISE EXCEPTION 'This account is not authorized';
  END IF;
  IF _endpoint !~ '^https://' THEN
    RAISE EXCEPTION 'Invalid push endpoint';
  END IF;
  INSERT INTO public.push_subscriptions(user_id, endpoint, p256dh, auth, user_agent)
  VALUES (auth.uid(), _endpoint, _p256dh, _auth, left(_user_agent, 400))
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    user_agent = EXCLUDED.user_agent,
    created_at = now();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) TO authenticated;

-- ---------------------------------------------------------------
-- Envío: la base de datos avisa a la Edge Function "push"
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.post_push_event(_payload jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE _url text; _secret text;
BEGIN
  SELECT decrypted_secret INTO _url FROM vault.decrypted_secrets WHERE name = 'push_function_url';
  SELECT decrypted_secret INTO _secret FROM vault.decrypted_secrets WHERE name = 'push_webhook_secret';
  IF _url IS NULL OR _secret IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := _url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', _secret),
    body := _payload,
    timeout_milliseconds := 5000
  );
EXCEPTION WHEN OTHERS THEN
  -- Un fallo al notificar nunca debe impedir guardar el mensaje o el estado.
  RAISE WARNING 'post_push_event failed: %', SQLERRM;
END;
$$;

CREATE OR REPLACE FUNCTION public.dispatch_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'profiles' THEN
    IF NEW.mood IS NOT DISTINCT FROM OLD.mood THEN RETURN NEW; END IF;
    PERFORM public.post_push_event(jsonb_build_object(
      'type', 'mood', 'record', jsonb_build_object('id', NEW.id, 'mood', NEW.mood)));
  ELSIF TG_TABLE_NAME = 'messages' THEN
    PERFORM public.post_push_event(jsonb_build_object(
      'type', 'message', 'record', jsonb_build_object(
        'id', NEW.id, 'couple_id', NEW.couple_id, 'author_id', NEW.author_id, 'text', NEW.text)));
  ELSIF TG_TABLE_NAME = 'alerts' THEN
    PERFORM public.post_push_event(jsonb_build_object(
      'type', 'alert', 'record', jsonb_build_object(
        'id', NEW.id, 'sender_id', NEW.sender_id, 'recipient_id', NEW.recipient_id)));
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_dispatch_push AFTER UPDATE OF mood ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.dispatch_push();
CREATE TRIGGER messages_dispatch_push AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.dispatch_push();
CREATE TRIGGER alerts_dispatch_push AFTER INSERT ON public.alerts
FOR EACH ROW EXECUTE FUNCTION public.dispatch_push();

REVOKE EXECUTE ON FUNCTION public.post_push_event(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.dispatch_push() FROM PUBLIC, anon, authenticated;

-- Recordatorio diario (07:00 UTC = 9:00 en verano / 8:00 en invierno en España):
-- fechas especiales de hoy y mañana, y planes de la agenda de hoy.
SELECT cron.schedule(
  'connect-hearts-daily-push',
  '0 7 * * *',
  $$ SELECT public.post_push_event('{"type":"daily"}'::jsonb) $$
);
