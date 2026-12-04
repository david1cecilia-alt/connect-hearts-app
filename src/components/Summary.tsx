import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { BookScene, type Pile } from "@/components/BookScene";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { MoodId } from "@/lib/couple-data";
import { useCouple } from "@/lib/couple-store";
import { imagesFor, memberFromEmail } from "@/lib/members";
import {
  addDays,
  examName,
  kindInfo,
  SCHEDULE_KINDS,
  startOfDay,
  startOfWeek,
  type ScheduleItem,
} from "@/lib/schedule";
import { useSchedule } from "@/lib/schedule-store";

type Period = "semana" | "mes";

const ZONES: Array<{ name: string; from: number; color: string; mood: MoodId; bg: string }> = [
  { name: "Ligera", from: 0, color: "#c0392b", mood: "sad", bg: "#fbe9e6" },
  { name: "Normal", from: 0.5, color: "#d9682a", mood: "good", bg: "#fdeee2" },
  { name: "Estudiante", from: 0.8, color: "#c99412", mood: "happy", bg: "#fbf1d9" },
  { name: "Cargada", from: 1.1, color: "#6f9e2c", mood: "tired", bg: "#eef5e3" },
  { name: "Brutal", from: 1.4, color: "#2f8a3c", mood: "love", bg: "#e8f3e2" },
];

function zoneFor(ratio: number) {
  return ZONES.reduce((zone, z) => (ratio >= z.from ? z : zone), ZONES[0]!);
}

function parseDay(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Rango del periodo: [inicio, fin). */
function rangeFor(period: Period, from: Date) {
  if (period === "semana") {
    const start = startOfWeek(from);
    return { start, end: addDays(start, 7) };
  }
  const start = new Date(from.getFullYear(), from.getMonth(), 1);
  return { start, end: new Date(from.getFullYear(), from.getMonth() + 1, 1) };
}

function defaultStart(period: Period) {
  const today = startOfDay(new Date());
  return period === "semana"
    ? addDays(startOfWeek(today), -7)
    : new Date(today.getFullYear(), today.getMonth() - 1, 1);
}

function minutesBetween(item: ScheduleItem, start: Date, end: Date) {
  const a = Math.max(new Date(item.starts_at).getTime(), start.getTime());
  const b = Math.min(new Date(item.ends_at).getTime(), end.getTime(), Date.now());
  return b > a ? (b - a) / 60_000 : 0;
}

function formatHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m}` : `${h} h`;
}

export function SummaryPage({
  periodo,
  desde,
}: {
  periodo?: string | undefined;
  desde?: string | undefined;
}) {
  const period: Period = periodo === "mes" ? "mes" : "semana";
  const { user, profile } = useCouple();
  const { subjects } = useSchedule();
  const navigate = useNavigate();
  const fromKey = desde && parseDay(desde) ? desde : dayKey(defaultStart(period));
  // Fechas estables entre renders (si no, la animación se reiniciaría en cada render).
  const { start, end } = useMemo(() => rangeFor(period, parseDay(fromKey)!), [period, fromKey]);
  const [items, setItems] = useState<ScheduleItem[] | null>(null);
  const [pendingGrades, setPendingGrades] = useState(0);
  const [done, setDone] = useState(false);
  const [replay, setReplay] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setItems(null);
    setDone(false);
    const lookAhead = period === "semana" ? addDays(end, 7) : end;
    void supabase
      .from("schedule_items")
      .select("*")
      .eq("owner_id", user.id)
      .gt("ends_at", start.toISOString())
      .lt("starts_at", lookAhead.toISOString())
      .order("starts_at")
      .then(({ data }) => {
        if (!cancelled) setItems(data ?? []);
      });
    void supabase
      .from("schedule_items")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("kind", "exam")
      .is("actual_grade", null)
      .lt("ends_at", new Date().toISOString())
      .gt("ends_at", new Date(Date.now() - 120 * 86_400_000).toISOString())
      .then(({ count }) => {
        if (!cancelled) setPendingGrades(count ?? 0);
      });
    return () => {
      cancelled = true;
    };
  }, [user, period, start, end, subjects.length]);

  const weeklyGoal = profile?.weekly_goal_hours ?? null;

  const data = useMemo(() => {
    if (!items) return null;
    const inPeriod = items.filter(
      (item) => new Date(item.ends_at) > start && new Date(item.starts_at) < end,
    );
    const byKind = new Map<string, number>();
    for (const item of inPeriod) {
      if (item.kind === "exam") continue;
      byKind.set(item.kind, (byKind.get(item.kind) ?? 0) + minutesBetween(item, start, end));
    }
    const studyMinutes = byKind.get("study") ?? 0;
    const hours = Math.round(studyMinutes / 60);
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);
    const goal = weeklyGoal ? Math.round((weeklyGoal * days) / 7) : null;

    let piles: Pile[];
    if (period === "semana") {
      piles = [{ hours, goal: weeklyGoal }];
    } else {
      piles = [];
      let cursor = start;
      let n = 1;
      while (cursor < end) {
        const next = new Date(Math.min(addDays(startOfWeek(cursor), 7).getTime(), end.getTime()));
        const minutes = inPeriod
          .filter((item) => item.kind === "study")
          .reduce((sum, item) => sum + minutesBetween(item, cursor, next), 0);
        piles.push({ hours: Math.round(minutes / 60), goal: weeklyGoal, label: `S${n}` });
        cursor = next;
        n++;
      }
    }
    const upcoming =
      period === "semana"
        ? items.filter(
            (item) =>
              item.kind === "exam" &&
              new Date(item.starts_at) >= end &&
              new Date(item.starts_at) < addDays(end, 7),
          )
        : [];
    return { byKind, hours, goal, piles, upcoming };
  }, [items, start, end, weeklyGoal, period]);

  const member = memberFromEmail(user?.email);
  const zone = data?.goal ? zoneFor(data.hours / data.goal) : null;
  const mood: MoodId = done && zone ? zone.mood : "calm";
  const characterSrc = imagesFor(member)?.mimo?.[mood];

  const today = startOfDay(new Date());
  const canGoNext = rangeFor(period, today).start > start;
  function go(direction: 1 | -1) {
    const next =
      period === "semana"
        ? addDays(start, 7 * direction)
        : new Date(start.getFullYear(), start.getMonth() + direction, 1);
    void navigate({ to: "/resumen", search: { periodo: period, desde: dayKey(next) } as never });
  }

  const title =
    period === "semana"
      ? `${new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(start)} – ${new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(addDays(end, -1))}`
      : new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(start);
  const diff = data?.goal ? data.hours - data.goal : 0;

  return (
    <AppShell title={period === "semana" ? "Tu semana" : "Tu mes"} eyebrow="Resumen de estudio">
      <div className="mx-auto max-w-md">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link to="/horario" className="schedule-shortcut">
            <ArrowLeft className="size-4" /> Mi horario
          </Link>
          <div className="summary-tabs" role="group" aria-label="Periodo">
            {(["semana", "mes"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={period === option}
                onClick={() =>
                  void navigate({
                    to: "/resumen",
                    search: { periodo: option, desde: dayKey(defaultStart(option)) } as never,
                  })
                }
              >
                {option === "semana" ? "Semana" : "Mes"}
              </button>
            ))}
          </div>
        </div>

        <section className="surface-card text-center">
          <div className="mb-3 flex items-center justify-between gap-2">
            <Button size="icon-sm" variant="ghost" onClick={() => go(-1)} aria-label="Anterior">
              <ChevronLeft />
            </Button>
            <h2 className="font-display text-lg font-bold first-letter:uppercase">{title}</h2>
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={() => go(1)}
              disabled={!canGoNext}
              aria-label="Siguiente"
            >
              <ChevronRight />
            </Button>
          </div>

          {data ? (
            <BookScene
              key={`${period}-${start.getTime()}`}
              piles={data.piles}
              replayKey={replay}
              character={
                characterSrc
                  ? { src: characterSrc, alt: `${profile?.display_name ?? ""}, ${mood}` }
                  : null
              }
              onDone={() => setDone(true)}
            />
          ) : (
            <div className="book-scene grid place-items-center" style={{ height: 360 }}>
              <span className="text-sm text-muted-foreground">Contando libros…</span>
            </div>
          )}

          <div className="summary-reveal mt-4 min-h-24" data-show={done || undefined}>
            {data && zone ? (
              <>
                <p className="summary-zone" style={{ color: zone.color }}>
                  {zone.name}
                </p>
                <p className="text-sm text-muted-foreground">
                  {data.hours} h de estudio de {data.goal} h
                </p>
                <span
                  className="summary-chip"
                  style={{
                    background: diff < 0 ? "#fbe9e6" : diff > 0 ? "#e8f3e2" : "#fbf1d9",
                    color: diff < 0 ? "#a8352a" : diff > 0 ? "#2f7a36" : "#8a6510",
                  }}
                >
                  {diff < 0
                    ? `Te faltaron ${-diff} h`
                    : diff > 0
                      ? `Te pasaste ${diff} h 🔥`
                      : "Objetivo clavado 🎯"}
                </span>
              </>
            ) : data ? (
              <>
                <p className="summary-zone text-primary">{data.hours} h de estudio</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pon tu objetivo de horas en{" "}
                  <Link to="/horario" className="font-bold text-primary underline">
                    Mi horario
                  </Link>{" "}
                  (botón 🎯 de la vista semanal) para ver tu nivel.
                </p>
              </>
            ) : null}
          </div>
          <Button
            variant="ghost"
            className="mt-1 rounded-full"
            onClick={() => {
              setDone(false);
              setReplay((n) => n + 1);
            }}
          >
            <RotateCcw /> Repetir
          </Button>
        </section>

        {data ? (
          <section className="surface-card mt-4">
            <h2 className="section-title">Horas por tipo</h2>
            {data.byKind.size ? (
              <ul className="mt-2 grid gap-1.5">
                {SCHEDULE_KINDS.filter((k) => data.byKind.get(k.id)).map((k) => (
                  <li key={k.id} className="flex items-center justify-between text-sm">
                    <span>
                      {k.emoji} {k.label}
                    </span>
                    <strong>{formatHours(data.byKind.get(k.id) ?? 0)}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                Nada en el horario en estas fechas.
              </p>
            )}
            {data.upcoming.length ? (
              <>
                <h2 className="section-title mt-4">Exámenes de esta semana</h2>
                <ul className="mt-2 grid gap-1.5">
                  {data.upcoming.map((exam) => (
                    <li key={exam.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate">
                        {kindInfo(exam.kind).emoji} {examName(exam)}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {new Intl.DateTimeFormat("es-ES", {
                          weekday: "short",
                          day: "numeric",
                        }).format(new Date(exam.starts_at))}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {pendingGrades ? (
              <Link to="/asignaturas" className="mt-4 block text-sm font-bold text-primary">
                📝 Te {pendingGrades === 1 ? "falta 1 nota" : `faltan ${pendingGrades} notas`} por
                poner →
              </Link>
            ) : null}
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
