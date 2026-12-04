-- Lectura de la configuración push desde Vault (solo service_role, la usa la Edge Function).
-- Los valores se crean aparte, NUNCA en el repositorio:
--   select vault.create_secret('<url>/functions/v1/push', 'push_function_url');
--   select vault.create_secret('<aleatorio>', 'push_webhook_secret');
--   select vault.create_secret('<privada>', 'vapid_private_key');
--   select vault.create_secret('<pública>', 'vapid_public_key');
CREATE OR REPLACE FUNCTION public.get_push_config()
RETURNS TABLE(webhook_secret text, vapid_public text, vapid_private text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'push_webhook_secret'),
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'vapid_public_key'),
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'vapid_private_key');
$$;
REVOKE EXECUTE ON FUNCTION public.get_push_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_push_config() TO service_role;
