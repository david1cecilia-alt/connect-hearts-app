import type { SpecialDate } from "./couple-store";

export const specialDateKinds = [
  { id: "anniversary", label: "Aniversario", emoji: "💞" },
  { id: "birthday", label: "Cumpleaños", emoji: "🎂" },
  { id: "other", label: "Otra fecha", emoji: "⭐" },
] as const;

export function kindInfo(kind: SpecialDate["kind"]) {
  return specialDateKinds.find((k) => k.id === kind) ?? specialDateKinds[2];
}

function isLeap(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Próxima vez que se celebra (hoy incluido). Un 29/02 se celebra el 28/02 en años no bisiestos. */
export function nextOccurrence(row: Pick<SpecialDate, "month" | "day">, from = new Date()) {
  const today = startOfDay(from);
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const day = row.month === 2 && row.day === 29 && !isLeap(year) ? 28 : row.day;
    const candidate = new Date(year, row.month - 1, day);
    if (candidate >= today) return candidate;
  }
  return today;
}

export function daysUntil(row: Pick<SpecialDate, "month" | "day">, from = new Date()) {
  const ms = nextOccurrence(row, from).getTime() - startOfDay(from).getTime();
  return Math.round(ms / 86_400_000);
}

export function countdownLabel(days: number) {
  if (days === 0) return "¡Hoy!";
  if (days === 1) return "Mañana";
  return `En ${days} días`;
}

/** "cumple 25", "3 años juntos"… según el tipo y el año (si se sabe). */
export function milestone(row: Pick<SpecialDate, "kind" | "year" | "month" | "day">) {
  if (!row.year) return null;
  const n = nextOccurrence(row).getFullYear() - row.year;
  if (n <= 0) return null;
  if (row.kind === "birthday") return `cumple ${n}`;
  return `cumplimos ${n} ${n === 1 ? "año" : "años"}`;
}

export function formatDayMonth(row: Pick<SpecialDate, "month" | "day">) {
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" }).format(
    new Date(2000, row.month - 1, row.day),
  );
}

export function sortByNext<T extends Pick<SpecialDate, "month" | "day">>(rows: T[]) {
  return [...rows].sort((a, b) => daysUntil(a) - daysUntil(b));
}

export function originalDate(row: Pick<SpecialDate, "month" | "day" | "year">) {
  return row.year ? new Date(row.year, row.month - 1, row.day) : null;
}

/** Tiempo transcurrido desde la fecha original: años, meses, días y total de días. */
export function elapsedSince(row: Pick<SpecialDate, "month" | "day" | "year">, to = new Date()) {
  const start = originalDate(row);
  if (!start) return null;
  const end = startOfDay(to);
  if (start > end) return null;
  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  let days = end.getDate() - start.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(end.getFullYear(), end.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  return { years, months, days, totalDays };
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "2 años, 3 meses y 5 días" (omite las partes a cero). */
export function formatElapsed(e: { years: number; months: number; days: number }) {
  const parts = [
    e.years ? plural(e.years, "año", "años") : null,
    e.months ? plural(e.months, "mes", "meses") : null,
    e.days ? plural(e.days, "día", "días") : null,
  ].filter(Boolean) as string[];
  if (!parts.length) return "hoy mismo";
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}`;
}

/** Texto principal bajo el título según el tipo. */
export function detailLine(row: Pick<SpecialDate, "kind" | "month" | "day" | "year">) {
  const e = elapsedSince(row);
  if (row.kind === "anniversary" && e) return `Juntos desde hace ${formatElapsed(e)}`;
  if (row.kind === "birthday" && e) return `Tiene ${plural(e.years, "año", "años")}`;
  if (row.kind === "other" && e && e.years > 0) return `Hace ${formatElapsed(e)}`;
  return null;
}
