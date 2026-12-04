import type { Tables } from "@/integrations/supabase/types";
import type { ScheduleItem } from "./schedule";

/**
 * Eventos de la agenda vinculados a "Mi horario".
 *
 * Cada evento que te toca (lo creaste tú o es "para los dos") se guarda en tu horario como
 * bloque Personal. Si el hueco está libre se mete solo; si choca con algo, hay que quitar o
 * mover lo que estorba antes de meterlo. Todo se calcula en el móvil de cada uno, porque el
 * horario es privado (RLS) y nadie puede ver el del otro.
 */

export type SharedEvent = Tables<"events">;

/** Si un evento no tiene duración, se reserva 1 h. */
export const DEFAULT_EVENT_MINUTES = 60;

const MINUTE = 60_000;
const TITLE_MAX = 80;

export type EventRange = { start: Date; end: Date; title: string };

export function eventRange(event: SharedEvent): EventRange {
  const start = new Date(event.starts_at);
  const minutes =
    event.duration_minutes && event.duration_minutes > 0
      ? event.duration_minutes
      : DEFAULT_EVENT_MINUTES;
  return {
    start,
    end: new Date(start.getTime() + minutes * MINUTE),
    title: event.title.trim().slice(0, TITLE_MAX) || "Evento",
  };
}

/** ¿Este evento va a mi horario? */
export function eventIsMine(event: SharedEvent, myId: string) {
  return event.created_by === myId || event.for_both;
}

export type EventConflict = {
  event: SharedEvent;
  range: EventRange;
  /** Bloque ya vinculado a este evento (si el evento cambió de hora y ahora choca). */
  linked: ScheduleItem | null;
  /** Bloques que hay que quitar o mover para que quepa el evento. */
  blocking: ScheduleItem[];
};

export type EventSyncPlan = {
  insert: Array<{ event: SharedEvent; range: EventRange }>;
  update: Array<{ item: ScheduleItem; range: EventRange }>;
  remove: ScheduleItem[];
  conflicts: EventConflict[];
};

function sameRange(item: ScheduleItem, range: EventRange) {
  return (
    new Date(item.starts_at).getTime() === range.start.getTime() &&
    new Date(item.ends_at).getTime() === range.end.getTime() &&
    (item.title ?? "") === range.title
  );
}

/**
 * Qué hay que cambiar en mi horario para que refleje los eventos.
 * Solo mira eventos que aún no han terminado: los bloques de eventos pasados se dejan como están.
 */
export function planEventSync(
  events: SharedEvent[],
  items: ScheduleItem[],
  myId: string,
  now: Date = new Date(),
): EventSyncPlan {
  const plan: EventSyncPlan = { insert: [], update: [], remove: [], conflicts: [] };
  const linkedByEvent = new Map<string, ScheduleItem>();
  for (const item of items) if (item.event_id) linkedByEvent.set(item.event_id, item);

  for (const event of events) {
    const range = eventRange(event);
    if (range.end.getTime() <= now.getTime()) continue;
    const linked = linkedByEvent.get(event.id) ?? null;

    if (!eventIsMine(event, myId)) {
      // Dejó de ser "para los dos" (la base de datos ya lo borra; esto es por si acaso).
      if (linked) plan.remove.push(linked);
      continue;
    }
    if (linked && sameRange(linked, range)) continue;

    const blocking = items.filter(
      (item) =>
        item.id !== linked?.id &&
        new Date(item.starts_at).getTime() < range.end.getTime() &&
        new Date(item.ends_at).getTime() > range.start.getTime(),
    );
    if (blocking.length) {
      plan.conflicts.push({ event, range, linked, blocking });
    } else if (linked) {
      plan.update.push({ item: linked, range });
    } else {
      plan.insert.push({ event, range });
    }
  }

  plan.conflicts.sort((a, b) => a.range.start.getTime() - b.range.start.getTime());
  return plan;
}

/** Clave de un choque: si el evento cambia de hora, es un choque nuevo. */
export function conflictKey(conflict: EventConflict) {
  return `${conflict.event.id}@${conflict.range.start.getTime()}-${conflict.range.end.getTime()}`;
}
