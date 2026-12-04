-- Eventos de la agenda vinculados a "Mi horario".
-- Cada evento se guarda también como bloque Personal en el horario de quien lo crea y, si es
-- "para los dos", en el de la pareja. Solo añade columnas, un índice y triggers; no cambia datos.

-- ¿El evento es también para la pareja? (lo decide quien lo crea).
ALTER TABLE public.events ADD COLUMN for_both boolean NOT NULL DEFAULT false;
GRANT UPDATE (for_both) ON public.events TO authenticated;

-- Bloque del horario que viene de un evento. Si se borra el evento, se borra el bloque.
-- No se da permiso de UPDATE sobre event_id: un bloque no puede cambiar de evento.
ALTER TABLE public.schedule_items
  ADD COLUMN event_id uuid REFERENCES public.events(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX schedule_items_owner_event_idx
  ON public.schedule_items (owner_id, event_id)
  WHERE event_id IS NOT NULL;

-- Solo se puede vincular un evento de tu pareja si lo creaste tú o es "para los dos".
-- Los bloques de eventos siempre son de tipo Personal.
CREATE OR REPLACE FUNCTION public.check_schedule_event_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.event_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.kind <> 'personal' THEN
    RAISE EXCEPTION 'event blocks must be personal';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = NEW.event_id
      AND public.is_couple_member(e.couple_id, NEW.owner_id)
      AND (e.created_by = NEW.owner_id OR e.for_both)
  ) THEN
    RAISE EXCEPTION 'event not available for this schedule';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_schedule_event_link() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER schedule_items_event_link
BEFORE INSERT OR UPDATE OF kind ON public.schedule_items
FOR EACH ROW EXECUTE FUNCTION public.check_schedule_event_link();

-- Si un evento deja de ser "para los dos", se quita del horario de la pareja.
CREATE OR REPLACE FUNCTION public.unlink_event_from_partner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.for_both AND NOT NEW.for_both THEN
    DELETE FROM public.schedule_items
    WHERE event_id = NEW.id AND owner_id <> NEW.created_by;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.unlink_event_from_partner() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER events_unlink_partner
AFTER UPDATE OF for_both ON public.events
FOR EACH ROW EXECUTE FUNCTION public.unlink_event_from_partner();
