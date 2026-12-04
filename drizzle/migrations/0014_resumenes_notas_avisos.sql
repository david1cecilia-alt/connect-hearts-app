-- Resúmenes, bandeja de avisos, asignaturas y notas, y nuevas reglas de avisos del horario.
-- Especificación: doc `claude/resumenes-avisos-notas-spec.md` del Proyecto de Claude.
-- Solo añade objetos y columnas nuevas; no borra ni cambia datos existentes.

-- ---- 1. Bandeja de avisos ----------------------------------------------------
-- La Edge Function `push` guarda aquí cada aviso que envía (aunque el push falle),
-- para poder repasarlos en la app con el móvil en silencio.
CREATE TABLE public.notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  url text NOT NULL DEFAULT '/',
  tag text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX notification_log_user_created_idx ON public.notification_log (user_id, created_at DESC);

ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_log FROM anon, authenticated;
GRANT SELECT ON public.notification_log TO authenticated;
GRANT UPDATE (read_at) ON public.notification_log TO authenticated;
GRANT ALL ON public.notification_log TO service_role;

CREATE POLICY "Owner views own notifications" ON public.notification_log
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) AND public.is_authorized_member());

CREATE POLICY "Owner marks own notifications read" ON public.notification_log
FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()) AND public.is_authorized_member())
WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_authorized_member());

ALTER PUBLICATION supabase_realtime ADD TABLE public.notification_log;

-- ---- 2. Asignaturas -----------------------------------------------------------
-- Privadas del dueño, como el horario.
CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  emoji text CHECK (emoji IS NULL OR char_length(emoji) <= 8),
  color text CHECK (color IS NULL OR color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, name)
);

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.subjects FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.subjects TO authenticated;
GRANT UPDATE (name, emoji, color) ON public.subjects TO authenticated;
GRANT ALL ON public.subjects TO service_role;

CREATE POLICY "Owner manages own subjects" ON public.subjects
FOR ALL TO authenticated
USING (owner_id = (SELECT auth.uid()) AND public.is_authorized_member())
WITH CHECK (owner_id = (SELECT auth.uid()) AND public.is_authorized_member());

ALTER PUBLICATION supabase_realtime ADD TABLE public.subjects;

-- ---- 3. Exámenes: asignatura, cuatrimestre, peso y notas -----------------------
ALTER TABLE public.schedule_items
  ADD COLUMN subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  ADD COLUMN term text CHECK (term IS NULL OR term IN ('1', '2', 'anual')),
  ADD COLUMN weight numeric(5, 2) CHECK (weight IS NULL OR (weight > 0 AND weight <= 100)),
  ADD COLUMN expected_grade numeric(4, 2) CHECK (expected_grade IS NULL OR expected_grade BETWEEN 0 AND 10),
  ADD COLUMN actual_grade numeric(4, 2) CHECK (actual_grade IS NULL OR actual_grade BETWEEN 0 AND 10);

-- La asignatura tiene que ser del mismo dueño.
CREATE OR REPLACE FUNCTION public.check_schedule_subject_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.subject_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.subjects s WHERE s.id = NEW.subject_id AND s.owner_id = NEW.owner_id
  ) THEN
    RAISE EXCEPTION 'subject does not belong to owner';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_schedule_subject_owner() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER schedule_items_subject_owner BEFORE INSERT OR UPDATE OF subject_id ON public.schedule_items
FOR EACH ROW EXECUTE FUNCTION public.check_schedule_subject_owner();

CREATE INDEX schedule_items_subject_idx ON public.schedule_items (subject_id);

GRANT UPDATE (subject_id, term, weight, expected_grade, actual_grade) ON public.schedule_items TO authenticated;

-- ---- 4. Perfil: objetivo semanal y teléfono -----------------------------------
ALTER TABLE public.profiles
  ADD COLUMN weekly_goal_hours smallint CHECK (weekly_goal_hours IS NULL OR weekly_goal_hours BETWEEN 1 AND 100),
  ADD COLUMN phone text CHECK (phone IS NULL OR phone ~ '^\+?[0-9 ]{6,20}$');

GRANT UPDATE (weekly_goal_hours, phone) ON public.profiles TO authenticated;

-- ---- 5. Nuevas reglas de avisos del horario -----------------------------------
-- Estudio (a quien estudia y a su pareja), teniendo en cuenta el bloque anterior y el siguiente
-- del mismo dueño (de cualquier tipo):
--   study_start       Empieza y no hay nada en la hora anterior: ánimo + aviso a la pareja.
--   study_start_quiet Empieza tras un descanso de < 1 h después de algo que no es estudio:
--                     solo la pareja (a quien estudia ya le llegó el descanso).
--   (sin aviso)       Empieza tras otro bloque de estudio con < 1 h de hueco.
--   study_end         Termina y no hay nada en la hora siguiente: bien hecho + aviso a la pareja.
--   study_end_break   Termina y en < 1 h empieza algo que no es estudio: bien hecho y descanso,
--                     y aviso a la pareja.
--   study_break       Termina y en < 1 h empieza otro estudio: solo descanso ☕.
--   (sin aviso)       Termina y el siguiente estudio empieza justo a la vez (sin hueco).
--   break             Termina algo que no es estudio y en < 1 h empieza otro bloque: descanso ☕.
-- Examen:
--   exam_eve          Al dueño, 21:00 del día anterior.
--   exam_partner_eve  A la pareja, 21:00 del día anterior.
--   exam_partner_soon A la pareja, 15 min antes.
--   exam_luck         Al dueño, 5 min antes ("¡Suerte!").
-- Prácticas, trabajo y personal: soon, 15 min antes (al dueño), como antes.
-- Se quitan el aviso de la mañana a la pareja y el de 15 min antes al dueño del examen.

CREATE OR REPLACE FUNCTION public.schedule_due_notifications(_now timestamptz DEFAULT now())
RETURNS TABLE (item_id uuid, kind text, due_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH candidates AS (
    SELECT i.id AS cid,
           i.owner_id AS cowner,
           i.kind AS ckind,
           i.starts_at AS cstart,
           i.ends_at AS cend,
           i.updated_at AS cupdated,
           (i.starts_at AT TIME ZONE 'Europe/Madrid')::date AS cday,
           p.kind AS pkind,
           i.starts_at - p.ends_at AS pgap,
           n.kind AS nkind,
           n.starts_at - i.ends_at AS ngap
    FROM public.schedule_items i
    LEFT JOIN LATERAL (
      SELECT x.kind, x.ends_at FROM public.schedule_items x
      WHERE x.owner_id = i.owner_id AND x.id <> i.id AND x.ends_at <= i.starts_at
      ORDER BY x.ends_at DESC LIMIT 1
    ) p ON true
    LEFT JOIN LATERAL (
      SELECT x.kind, x.starts_at FROM public.schedule_items x
      WHERE x.owner_id = i.owner_id AND x.id <> i.id AND x.starts_at >= i.ends_at
      ORDER BY x.starts_at ASC LIMIT 1
    ) n ON true
    WHERE i.ends_at > _now - interval '15 minutes'
      AND i.starts_at < _now + interval '2 days'
  ),
  due AS (
    -- Inicio de estudio
    SELECT cid, CASE
             WHEN pgap IS NULL OR pgap >= interval '1 hour' THEN 'study_start'
             WHEN pkind = 'study' THEN NULL
             ELSE 'study_start_quiet'
           END AS dkind, cstart AS ddue, cupdated
      FROM candidates WHERE ckind = 'study'
    UNION ALL
    -- Fin de cualquier bloque
    SELECT cid, CASE
             WHEN ckind = 'study' AND (ngap IS NULL OR ngap >= interval '1 hour') THEN 'study_end'
             WHEN ckind = 'study' AND nkind = 'study' AND ngap = interval '0' THEN NULL
             WHEN ckind = 'study' AND nkind = 'study' THEN 'study_break'
             WHEN ckind = 'study' THEN 'study_end_break'
             WHEN ckind <> 'exam' AND ngap > interval '0' AND ngap < interval '1 hour' THEN 'break'
             ELSE NULL
           END, cend, cupdated
      FROM candidates
    UNION ALL
    SELECT cid, 'exam_eve', ((cday - 1) + time '21:00') AT TIME ZONE 'Europe/Madrid', cupdated
      FROM candidates WHERE ckind = 'exam'
    UNION ALL
    SELECT cid, 'exam_partner_eve', ((cday - 1) + time '21:00') AT TIME ZONE 'Europe/Madrid', cupdated
      FROM candidates WHERE ckind = 'exam'
    UNION ALL
    SELECT cid, 'exam_partner_soon', cstart - interval '15 minutes', cupdated
      FROM candidates WHERE ckind = 'exam'
    UNION ALL
    SELECT cid, 'exam_luck', cstart - interval '5 minutes', cupdated
      FROM candidates WHERE ckind = 'exam'
    UNION ALL
    SELECT cid, 'soon', cstart - interval '15 minutes', cupdated
      FROM candidates WHERE ckind NOT IN ('study', 'exam')
  )
  SELECT d.cid, d.dkind, d.ddue
  FROM due d
  WHERE d.dkind IS NOT NULL
    AND d.ddue <= _now
    AND d.ddue > _now - interval '10 minutes'
    AND d.ddue >= d.cupdated - interval '1 minute'
    AND NOT EXISTS (
      SELECT 1 FROM public.schedule_notifications sn
      WHERE sn.item_id = d.cid AND sn.kind = d.dkind AND sn.due_at = d.ddue
    );
$$;
REVOKE EXECUTE ON FUNCTION public.schedule_due_notifications(timestamptz) FROM PUBLIC, anon, authenticated;

-- ---- 6. Resúmenes: lunes 9:00 (semana anterior) y día 1 a las 9:00 (mes anterior) ----
-- Sustituye al resumen del domingo 20:00. La tarea corre a las 7 y 8 UTC; solo actúa la
-- que cae a las 9:00 en Madrid (horario de invierno o de verano).
CREATE OR REPLACE FUNCTION public.schedule_summaries()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _local timestamp := now() AT TIME ZONE 'Europe/Madrid';
BEGIN
  IF extract(hour FROM _local) <> 9 THEN
    RETURN;
  END IF;
  IF extract(isodow FROM _local) = 1 THEN
    PERFORM public.post_push_event('{"type":"schedule_summary","period":"week"}'::jsonb);
  END IF;
  IF extract(day FROM _local) = 1 THEN
    PERFORM public.post_push_event('{"type":"schedule_summary","period":"month"}'::jsonb);
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.schedule_summaries() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('connect-hearts-schedule-weekly');
SELECT cron.schedule(
  'connect-hearts-schedule-summaries',
  '0 7,8 * * *',
  'SELECT public.schedule_summaries()'
);
