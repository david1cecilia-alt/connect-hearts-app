-- Avisos de "Mi horario" (fase 2).
--
-- Cada minuto, process_schedule_notifications() calcula qué avisos tocan, los apunta en
-- schedule_notifications (para no repetirlos nunca) y, solo si hay alguno, llama a la
-- Edge Function `push` con {"type":"schedule","items":[...]}.
--
-- Avisos (hora de Madrid):
--   study_start / study_end  Estudio: al empezar y al terminar (a quien estudia y a su pareja).
--   exam_eve                 Examen: a las 21:00 del día anterior (a quien tiene el examen).
--   exam_partner             Examen: a la pareja, a las 8:00 del día (o 1 h antes si es antes).
--   soon                     Todo menos estudio: 15 min antes (al dueño).
-- La clave incluye due_at: si se mueve un evento, se avisa otra vez a su nueva hora.
-- No se avisa de lo que se creó o movió después de su momento de aviso.
--
-- El domingo a las 20:00 se envía el resumen semanal ({"type":"schedule_weekly"}).
-- Solo añade objetos nuevos.

CREATE TABLE public.schedule_notifications (
  item_id uuid NOT NULL REFERENCES public.schedule_items(id) ON DELETE CASCADE,
  kind text NOT NULL,
  due_at timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, kind, due_at)
);

-- Solo la usa el servidor.
ALTER TABLE public.schedule_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.schedule_notifications FROM anon, authenticated;
GRANT ALL ON public.schedule_notifications TO service_role;

CREATE INDEX schedule_items_starts_idx ON public.schedule_items (starts_at);

CREATE OR REPLACE FUNCTION public.schedule_due_notifications(_now timestamptz DEFAULT now())
RETURNS TABLE (item_id uuid, kind text, due_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH candidates AS (
    SELECT i.id AS cid,
           i.kind AS ckind,
           i.starts_at AS cstart,
           i.ends_at AS cend,
           i.updated_at AS cupdated,
           (i.starts_at AT TIME ZONE 'Europe/Madrid')::date AS cday
    FROM public.schedule_items i
    WHERE i.ends_at > _now - interval '15 minutes'
      AND i.starts_at < _now + interval '2 days'
  ),
  due AS (
    SELECT cid, 'study_start'::text AS dkind, cstart AS ddue, cupdated
      FROM candidates WHERE ckind = 'study'
    UNION ALL
    SELECT cid, 'study_end', cend, cupdated
      FROM candidates WHERE ckind = 'study'
    UNION ALL
    SELECT cid, 'exam_eve', ((cday - 1) + time '21:00') AT TIME ZONE 'Europe/Madrid', cupdated
      FROM candidates WHERE ckind = 'exam'
    UNION ALL
    SELECT cid, 'exam_partner',
           least((cday + time '08:00') AT TIME ZONE 'Europe/Madrid', cstart - interval '1 hour'),
           cupdated
      FROM candidates WHERE ckind = 'exam'
    UNION ALL
    SELECT cid, 'soon', cstart - interval '15 minutes', cupdated
      FROM candidates WHERE ckind <> 'study'
  )
  SELECT d.cid, d.dkind, d.ddue
  FROM due d
  WHERE d.ddue <= _now
    AND d.ddue > _now - interval '10 minutes'
    AND d.ddue >= d.cupdated - interval '1 minute'
    AND NOT EXISTS (
      SELECT 1 FROM public.schedule_notifications n
      WHERE n.item_id = d.cid AND n.kind = d.dkind AND n.due_at = d.ddue
    );
$$;

CREATE OR REPLACE FUNCTION public.process_schedule_notifications()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _items jsonb;
BEGIN
  WITH inserted AS (
    INSERT INTO public.schedule_notifications (item_id, kind, due_at)
    SELECT d.item_id, d.kind, d.due_at FROM public.schedule_due_notifications() d
    ON CONFLICT DO NOTHING
    RETURNING schedule_notifications.item_id AS iid, schedule_notifications.kind AS ikind
  )
  SELECT jsonb_agg(jsonb_build_object('item_id', iid, 'kind', ikind)) INTO _items FROM inserted;

  -- Solo se llama a la Edge Function si hay algo que enviar.
  IF _items IS NOT NULL THEN
    PERFORM public.post_push_event(jsonb_build_object('type', 'schedule', 'items', _items));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.schedule_weekly_summary()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- La tarea corre a las 18 y 19 UTC del domingo; solo una de las dos es las 20:00 en Madrid.
  IF extract(isodow FROM now() AT TIME ZONE 'Europe/Madrid') = 7
     AND extract(hour FROM now() AT TIME ZONE 'Europe/Madrid') = 20 THEN
    PERFORM public.post_push_event('{"type":"schedule_weekly"}'::jsonb);
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.schedule_due_notifications(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.process_schedule_notifications() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.schedule_weekly_summary() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'connect-hearts-schedule-tick',
  '* * * * *',
  'SELECT public.process_schedule_notifications()'
);

SELECT cron.schedule(
  'connect-hearts-schedule-weekly',
  '0 18,19 * * 0',
  'SELECT public.schedule_weekly_summary()'
);
