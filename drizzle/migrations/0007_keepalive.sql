-- Ping mínimo para la tarea de GitHub que evita que el plan gratuito pause el proyecto.
-- No lee ni expone ningún dato.
CREATE OR REPLACE FUNCTION public.keepalive()
RETURNS timestamptz
LANGUAGE sql
STABLE
SET search_path = public
AS $$ SELECT now() $$;
REVOKE EXECUTE ON FUNCTION public.keepalive() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.keepalive() TO anon, authenticated, service_role;
