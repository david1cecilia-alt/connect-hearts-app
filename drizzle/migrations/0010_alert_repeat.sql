-- Aviso insistente: mientras un aviso de "Necesito que estés conmigo" siga sin ver,
-- se repite la notificación cada 30 segundos durante un máximo de 5 minutos.
-- La Edge Function `push` (tipo "alert_repeat") decide a quién y qué enviar.

CREATE OR REPLACE FUNCTION public.repeat_pending_alerts()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Solo se llama a la Edge Function si de verdad hay algo pendiente
  -- (así la tarea de cada 30 s no gasta invocaciones el resto del tiempo).
  IF EXISTS (
    SELECT 1 FROM public.alerts
    WHERE read_at IS NULL
      AND created_at > now() - interval '5 minutes'
      AND created_at < now() - interval '20 seconds'
  ) THEN
    PERFORM public.post_push_event('{"type":"alert_repeat"}'::jsonb);
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.repeat_pending_alerts() FROM PUBLIC, anon, authenticated;

-- Índice pequeño para que la comprobación de cada 30 s sea inmediata.
CREATE INDEX IF NOT EXISTS alerts_unread_created_at_idx
  ON public.alerts (created_at)
  WHERE read_at IS NULL;

SELECT cron.schedule(
  'connect-hearts-alert-repeat',
  '30 seconds',
  'SELECT public.repeat_pending_alerts()'
);
