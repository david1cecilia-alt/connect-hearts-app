import type { Database, Tables } from "@/integrations/supabase/types";

export type ScheduleItem = Tables<"schedule_items">;
export type ScheduleKind = Database["public"]["Enums"]["schedule_kind"];

export type Subject = Tables<"subjects">;
export type Term = "1" | "2" | "3" | "anual";
export type PeriodType = "cuatrimestre" | "trimestre" | "anual";
export type SubjectGrade = Tables<"subject_grades">;

export type ScheduleInput = {
  kind: ScheduleKind;
  title: string;
  startsAt: Date;
  endsAt: Date;
  notes: string;
  /** Solo exámenes. */
  subjectId?: string | null;
  term?: Term | null;
  weight?: number | null;
};

// Nombres de las asignaturas, para poder mostrar "Examen · Anatomía" en cualquier sitio.
// Lo rellena el ScheduleProvider al cargar las asignaturas.
const subjectNames = new Map<string, string>();
export function setSubjectNames(subjects: Subject[]) {
  subjectNames.clear();
  for (const subject of subjects) subjectNames.set(subject.id, subject.name);
}

/** Nombre corto de un examen: "Anatomía · Parcial 1", "Anatomía", o el título antiguo. */
export function examName(item: Pick<ScheduleItem, "title" | "subject_id">) {
  const subject = item.subject_id ? subjectNames.get(item.subject_id) : undefined;
  if (subject && item.title) return `${subject} · ${item.title}`;
  return subject || item.title || "Examen";
}

/** Solo para exámenes antiguos sin periodo: septiembre–enero = 1º, febrero–agosto = 2º. */
export function termFor(date: Date): Term {
  const month = date.getMonth();
  return month >= 8 || month === 0 ? "1" : "2";
}

/** Curso académico: de septiembre a agosto ("2026-27"). */
export function academicYear(date: Date) {
  const year = date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}

export const PERIOD_TYPES: Array<{ id: PeriodType; label: string }> = [
  { id: "cuatrimestre", label: "Por cuatrimestres" },
  { id: "trimestre", label: "Por trimestres" },
  { id: "anual", label: "Anual" },
];

/** Periodos que se pueden elegir según cómo va la asignatura. */
export function termOptions(type: PeriodType | string | null | undefined): Term[] {
  if (type === "trimestre") return ["1", "2", "3"];
  if (type === "anual") return ["anual"];
  return ["1", "2"];
}

export function termLabel(term: Term | string, type?: PeriodType | string | null) {
  if (term === "anual") return "Anual";
  const unit = type === "trimestre" ? "trimestre" : "cuatrimestre";
  const ordinal = term === "1" ? "1er" : term === "2" ? "2º" : "3er";
  return `${ordinal} ${unit}`;
}

export type GradeEntry = { grade: number | null; weight: number | null };

/** Media ponderada (sin peso, todas valen igual). Devuelve null si no hay notas. */
export function weightedAverage(entries: GradeEntry[]) {
  const graded = entries.filter((entry) => entry.grade !== null);
  if (!graded.length) return null;
  const anyWeight = graded.some((entry) => entry.weight);
  let sum = 0;
  let total = 0;
  for (const entry of graded) {
    const weight = anyWeight ? Number(entry.weight ?? 0) : 1;
    sum += Number(entry.grade) * weight;
    total += weight;
  }
  return total ? sum / total : null;
}

export const SCHEDULE_KINDS: Array<{ id: ScheduleKind; label: string; emoji: string }> = [
  { id: "study", label: "Estudio", emoji: "📚" },
  { id: "exam", label: "Examen", emoji: "📝" },
  { id: "practice", label: "Prácticas", emoji: "🩺" },
  { id: "work", label: "Trabajo", emoji: "💼" },
  { id: "personal", label: "Personal", emoji: "🌿" },
];

const FALLBACK_KIND = { id: "personal" as ScheduleKind, label: "Personal", emoji: "🌿" };

export function kindInfo(kind: ScheduleKind) {
  return SCHEDULE_KINDS.find((item) => item.id === kind) ?? FALLBACK_KIND;
}

/** "Examen · Farmacología", o solo el tipo si no tiene título. */
export function itemLabel(
  item: Pick<ScheduleItem, "kind" | "title"> & { subject_id?: string | null },
) {
  const kind = kindInfo(item.kind).label;
  if (item.kind === "exam" && item.subject_id) {
    return `${kind} · ${examName({ title: item.title, subject_id: item.subject_id })}`;
  }
  return item.title ? `${kind} · ${item.title}` : kind;
}

// ---------- Días (hora local del dispositivo, como el resto de la app) ----------

const MINUTE = 60_000;

export function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function addDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** La semana empieza en lunes. */
export function startOfWeek(date: Date) {
  const day = startOfDay(date);
  const offset = (day.getDay() + 6) % 7;
  return addDays(day, -offset);
}

export function weekDays(anchor: Date) {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** 6 semanas completas que cubren el mes del ancla. */
export function monthGrid(anchor: Date) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Minutos desde las 00:00 del día dado (puede ser <0 o >1440 si cae en otro día). */
export function minutesInto(day: Date, value: Date) {
  return Math.round((value.getTime() - startOfDay(day).getTime()) / MINUTE);
}

export function atMinutes(day: Date, minutes: number) {
  return new Date(startOfDay(day).getTime() + minutes * MINUTE);
}

export function formatTime(value: Date | string) {
  return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(
    new Date(value),
  );
}

export function formatHours(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest}` : `${hours} h`;
}

// ---------- Eventos de un día ----------

export type DaySegment = {
  item: ScheduleItem;
  /** Minutos desde las 00:00, recortados al día. */
  start: number;
  end: number;
};

/** Eventos que tocan ese día, recortados a sus 24 h (uno que cruza la medianoche sale en los dos días). */
export function segmentsForDay(items: ScheduleItem[], day: Date): DaySegment[] {
  return items
    .map((item) => ({
      item,
      start: Math.max(0, minutesInto(day, new Date(item.starts_at))),
      end: Math.min(1440, minutesInto(day, new Date(item.ends_at))),
    }))
    .filter((segment) => segment.end > segment.start)
    .sort((a, b) => a.start - b.start);
}

export type LoadLevel = "none" | "low" | "mid" | "high";

export type DaySummary = {
  /** Minutos ocupados sin contar exámenes. */
  busyMinutes: number;
  level: LoadLevel;
  exams: ScheduleItem[];
  count: number;
};

/** Color del día por horas ocupadas: <3 h verde, 3–6 h amarillo, >6 h rojo. Los exámenes no cuentan. */
export function summarizeDay(items: ScheduleItem[], day: Date): DaySummary {
  const segments = segmentsForDay(items, day);
  const exams = segments.filter((s) => s.item.kind === "exam").map((s) => s.item);
  const busyMinutes = segments
    .filter((s) => s.item.kind !== "exam")
    .reduce((total, s) => total + (s.end - s.start), 0);
  const level: LoadLevel =
    busyMinutes === 0 ? "none" : busyMinutes < 180 ? "low" : busyMinutes <= 360 ? "mid" : "high";
  return { busyMinutes, level, exams, count: segments.length };
}

// ---------- Huecos y solapamientos ----------

export function overlaps(
  items: ScheduleItem[],
  start: Date,
  end: Date,
  ignoreId?: string,
): ScheduleItem | undefined {
  return items.find(
    (item) =>
      item.id !== ignoreId &&
      new Date(item.starts_at).getTime() < end.getTime() &&
      new Date(item.ends_at).getTime() > start.getTime(),
  );
}

/** Hueco libre (en minutos del día) que contiene el minuto pulsado, o null si cae en un evento. */
export function gapAt(segments: DaySegment[], minute: number, ignoreId?: string) {
  let gapStart = 0;
  let gapEnd = 1440;
  for (const { item, start, end } of segments) {
    if (item.id === ignoreId) continue;
    if (minute >= start && minute < end) return null;
    if (end <= minute) gapStart = Math.max(gapStart, end);
    if (start > minute) gapEnd = Math.min(gapEnd, start);
  }
  return { start: gapStart, end: gapEnd };
}

const round15 = (minutes: number) => Math.round(minutes / 15) * 15;

/**
 * Franja que se propone al pulsar un hueco:
 * si el hueco es de 3 h o menos se rellena entero; si es mayor, 1 h desde donde se pulsa.
 */
export function suggestSlot(gap: { start: number; end: number }, tapped: number) {
  if (gap.end - gap.start <= 180) return { start: gap.start, end: gap.end };
  let start = Math.max(gap.start, Math.min(round15(tapped), gap.end - 15));
  const end = Math.min(start + 60, gap.end);
  if (end - start < 60) start = Math.max(gap.start, end - 60);
  return { start, end };
}
