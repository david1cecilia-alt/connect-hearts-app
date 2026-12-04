import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, MoveRight, Pencil, Trash2, X } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent,
} from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { friendlyError, run } from "@/lib/errors";
import {
  SCHEDULE_KINDS,
  addDays,
  atMinutes,
  dayKey,
  formatHours,
  formatTime,
  gapAt,
  itemLabel,
  examName,
  termLabel,
  termOptions,
  PERIOD_TYPES,
  type PeriodType,
  type Term,
  kindInfo,
  minutesInto,
  monthGrid,
  overlaps,
  sameDay,
  segmentsForDay,
  startOfDay,
  suggestSlot,
  summarizeDay,
  weekDays,
  type DaySegment,
  type ScheduleItem,
  type ScheduleKind,
} from "@/lib/schedule";
import { useSchedule } from "@/lib/schedule-store";
import { useCouple } from "@/lib/couple-store";
import { useEventConflicts } from "@/components/EventConflicts";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type View = "week" | "month";
type Draft = { item: ScheduleItem | null; day: Date; start: number; end: number };
type PendingMove = { item: ScheduleItem; start: Date; end: Date };

const HOUR_PX = 56;

export function SchedulePage() {
  const { items: savedItems, loading, moveItem, moveRequest, setMoveRequest } = useSchedule();
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [draft, setDraft] = useState<Draft | null>(null);
  const [menuItem, setMenuItem] = useState<ScheduleItem | null>(null);
  const [moving, setMoving] = useState<ScheduleItem | null>(null);
  const [moveNotice, setMoveNotice] = useState("");
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [linkedInfo, setLinkedInfo] = useState<ScheduleItem | null>(null);
  const { pending: pendingEvents, review: reviewEvent } = useEventConflicts();
  const today = startOfDay(new Date());

  // Viene del aviso de choque con un evento: se abre directamente en modo Mover.
  useEffect(() => {
    if (!moveRequest || moving?.id === moveRequest.itemId) return;
    const item = savedItems.find((candidate) => candidate.id === moveRequest.itemId);
    if (!item) return;
    const day = startOfDay(new Date(item.starts_at));
    setMoving(item);
    setMoveNotice("");
    setView("week");
    setAnchor(day);
    setSelected(day);
  }, [moveRequest, savedItems, moving]);

  // Mientras se mueve un bloque por un evento, la franja del evento cuenta como ocupada.
  const items = useMemo(
    () =>
      moving && moveRequest ? [...savedItems, pendingEventItem(moveRequest.blocker)] : savedItems,
    [savedItems, moving, moveRequest],
  );
  const movingMinutes = moving
    ? Math.round(
        (new Date(moving.ends_at).getTime() - new Date(moving.starts_at).getTime()) / 60_000,
      )
    : 0;

  function stopMoving() {
    setMoving(null);
    setMoveNotice("");
    setMoveRequest(null);
  }

  function openItem(item: ScheduleItem) {
    if (item.event_id) {
      setLinkedInfo(item);
      return true;
    }
    return false;
  }

  function shift(direction: 1 | -1) {
    if (view === "week") setAnchor((current) => addDays(current, 7 * direction));
    else setAnchor((current) => new Date(current.getFullYear(), current.getMonth() + direction, 1));
  }

  // Deslizar el calendario a izquierda o derecha cambia de semana o de mes.
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  function onTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }
  function onTouchEnd(event: TouchEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shift(dx < 0 ? 1 : -1);
  }

  function pickDay(day: Date) {
    if (moving) {
      tryMoveTo(moving, day);
      return;
    }
    setSelected(day);
  }

  // Mover: misma hora en el día elegido; si se pisa con algo, se elige un hueco de ese día.
  function tryMoveTo(item: ScheduleItem, day: Date) {
    const oldStart = new Date(item.starts_at);
    const duration = new Date(item.ends_at).getTime() - oldStart.getTime();
    const start = atMinutes(day, minutesInto(startOfDay(oldStart), oldStart));
    const end = new Date(start.getTime() + duration);
    const clash = overlaps(items, start, end, item.id);
    setSelected(day);
    if (clash) {
      setMoveNotice(
        `A esa hora ya tienes «${itemLabel(clash)}». Pulsa un hueco libre de este día.`,
      );
      return;
    }
    setMoveNotice("");
    setPendingMove({ item, start, end });
  }

  function moveIntoGap(
    item: ScheduleItem,
    day: Date,
    gap: { start: number; end: number },
    tapped: number,
  ) {
    const duration = Math.round(
      (new Date(item.ends_at).getTime() - new Date(item.starts_at).getTime()) / 60_000,
    );
    if (gap.end - gap.start < duration) {
      setMoveNotice(`Ese hueco es más corto que el evento (${formatHours(duration)}). Elige otro.`);
      return;
    }
    const startMinute = Math.min(
      Math.max(gap.start, Math.round(tapped / 15) * 15),
      gap.end - duration,
    );
    setMoveNotice("");
    setPendingMove({
      item,
      start: atMinutes(day, startMinute),
      end: atMinutes(day, startMinute + duration),
    });
  }

  const days = view === "week" ? weekDays(anchor) : monthGrid(anchor);
  const title =
    view === "week"
      ? weekTitle(days[0] ?? anchor, days[6] ?? anchor)
      : new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(anchor);

  return (
    <AppShell title="Mi horario" eyebrow="Solo lo ves tú">
      <div className="mx-auto max-w-4xl xl:max-w-5xl">
        <div className="schedule-shortcuts">
          <Link to="/resumen" className="schedule-shortcut">
            <span aria-hidden>📚</span> Resumen
          </Link>
          <Link to="/asignaturas" className="schedule-shortcut">
            <span aria-hidden>🎓</span> Asignaturas
          </Link>
        </div>
        {!moving && pendingEvents.length ? (
          <div role="status" className="event-pending-banner mb-4">
            <p className="min-w-0 flex-1 text-sm font-bold">
              ⚠️{" "}
              {pendingEvents.length === 1
                ? `«${pendingEvents[0]?.range.title}» no cabe en tu horario.`
                : `${pendingEvents.length} eventos no caben en tu horario.`}
            </p>
            <Button size="sm" variant="secondary" onClick={() => reviewEvent()}>
              Revisar
            </Button>
          </div>
        ) : null}
        {moving ? (
          <div role="status" className="schedule-move-banner mb-4">
            <MoveRight className="size-5 shrink-0" />
            <p className="min-w-0 flex-1 text-sm font-bold">
              {moveNotice || `Elige el día al que mover «${itemLabel(moving)}».`}
            </p>
            <button type="button" className="schedule-move-cancel" onClick={stopMoving}>
              <X className="size-4" />
              Cancelar
            </button>
          </div>
        ) : null}

        <section className="surface-card" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Button size="icon-sm" variant="ghost" onClick={() => shift(-1)}>
                <ChevronLeft />
                <span className="sr-only">
                  {view === "week" ? "Semana anterior" : "Mes anterior"}
                </span>
              </Button>
              <Button size="icon-sm" variant="ghost" onClick={() => shift(1)}>
                <ChevronRight />
                <span className="sr-only">
                  {view === "week" ? "Semana siguiente" : "Mes siguiente"}
                </span>
              </Button>
            </div>
            <h2 className="order-first w-full font-display text-lg font-bold first-letter:uppercase sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
              {title}
            </h2>
            <button
              type="button"
              className="schedule-today-btn ml-auto sm:ml-0"
              onClick={() => {
                setAnchor(today);
                setSelected(today);
              }}
            >
              Hoy
            </button>
            {view === "week" ? <WeeklyGoalButton /> : null}
            <div className="schedule-toggle" role="group" aria-label="Vista">
              {(["week", "month"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  onClick={() => {
                    setView(option);
                    setAnchor(selected);
                  }}
                >
                  {option === "week" ? "Semana" : "Mes"}
                </button>
              ))}
            </div>
          </div>

          {view === "week" ? (
            <div className="schedule-week">
              {days.map((day) => (
                <WeekCell
                  key={dayKey(day)}
                  day={day}
                  items={items}
                  today={sameDay(day, today)}
                  selected={sameDay(day, selected)}
                  moving={moving}
                  movingMinutes={movingMinutes}
                  onPick={pickDay}
                />
              ))}
            </div>
          ) : (
            <div className="schedule-month">
              {["L", "M", "X", "J", "V", "S", "D"].map((letter) => (
                <span key={letter} className="schedule-month-head" aria-hidden>
                  {letter}
                </span>
              ))}
              {days.map((day) => (
                <MonthCell
                  key={dayKey(day)}
                  day={day}
                  items={items}
                  outside={day.getMonth() !== anchor.getMonth()}
                  today={sameDay(day, today)}
                  selected={sameDay(day, selected)}
                  onPick={pickDay}
                />
              ))}
            </div>
          )}
          <LoadLegend />
        </section>

        <DayTimeline
          day={selected}
          items={items}
          loading={loading}
          moving={moving}
          onAdd={(start, end) => setDraft({ item: null, day: selected, start, end })}
          onOpen={(item) => {
            if (moving || openItem(item)) return;
            const start = new Date(item.starts_at);
            setDraft({
              item,
              day: startOfDay(start),
              start: minutesInto(startOfDay(start), start),
              end: minutesInto(startOfDay(start), new Date(item.ends_at)),
            });
          }}
          onLongPress={(item) => {
            if (moving || openItem(item)) return;
            setMenuItem(item);
          }}
          onMoveIntoGap={(gap, tapped) => moving && moveIntoGap(moving, selected, gap, tapped)}
        />
      </div>

      <ItemDialog draft={draft} onClose={() => setDraft(null)} />

      <Dialog open={Boolean(menuItem)} onOpenChange={(open) => !open && setMenuItem(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display">
              {menuItem ? `${kindInfo(menuItem.kind).emoji} ${itemLabel(menuItem)}` : ""}
            </DialogTitle>
            <DialogDescription>
              {menuItem
                ? `${formatTime(menuItem.starts_at)} – ${formatTime(menuItem.ends_at)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 grid gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                if (!menuItem) return;
                setMoving(menuItem);
                setMoveNotice("");
                setAnchor(selected);
                setView("week");
                setMenuItem(null);
              }}
            >
              <MoveRight />
              Mover a otro día
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                if (!menuItem) return;
                const start = new Date(menuItem.starts_at);
                setDraft({
                  item: menuItem,
                  day: startOfDay(start),
                  start: minutesInto(startOfDay(start), start),
                  end: minutesInto(startOfDay(start), new Date(menuItem.ends_at)),
                });
                setMenuItem(null);
              }}
            >
              <Pencil />
              Editar
            </Button>
            <DeleteButton item={menuItem} onDone={() => setMenuItem(null)} />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(pendingMove)} onOpenChange={(open) => !open && setPendingMove(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display">¿Mover aquí?</DialogTitle>
            <DialogDescription>
              {pendingMove
                ? `«${itemLabel(pendingMove.item)}» pasará al ${longDay(pendingMove.start)}, de ${formatTime(pendingMove.start)} a ${formatTime(pendingMove.end)}.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <ConfirmMoveFooter
            pending={pendingMove}
            onCancel={() => setPendingMove(null)}
            onConfirm={async (pending) => {
              await moveItem(pending.item.id, pending.start, pending.end);
              setPendingMove(null);
              stopMoving();
              setSelected(startOfDay(pending.start));
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(linkedInfo)} onOpenChange={(open) => !open && setLinkedInfo(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display">
              {linkedInfo ? `🗓️ ${linkedInfo.title ?? "Evento"}` : ""}
            </DialogTitle>
            <DialogDescription>
              {linkedInfo
                ? `${formatTime(linkedInfo.starts_at)} – ${formatTime(linkedInfo.ends_at)}. Viene de un evento de la agenda: para cambiarlo o quitarlo, edita el evento.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button asChild>
              <Link to="/agenda" onClick={() => setLinkedInfo(null)}>
                Ir a la agenda
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

/** Franja del evento que aún no está en el horario, pintada como un bloque más mientras se mueve. */
function pendingEventItem(blocker: {
  eventId: string;
  title: string;
  start: Date;
  end: Date;
}): ScheduleItem {
  const now = new Date().toISOString();
  return {
    id: `evento-pendiente-${blocker.eventId}`,
    owner_id: "",
    kind: "personal",
    title: `${blocker.title} (evento)`,
    starts_at: blocker.start.toISOString(),
    ends_at: blocker.end.toISOString(),
    notes: null,
    created_at: now,
    updated_at: now,
    subject_id: null,
    term: null,
    weight: null,
    expected_grade: null,
    actual_grade: null,
    event_id: blocker.eventId,
  };
}

// ---------- Calendario ----------

function WeekCell({
  day,
  items,
  today,
  selected,
  moving,
  movingMinutes,
  onPick,
}: {
  day: Date;
  items: ScheduleItem[];
  today: boolean;
  selected: boolean;
  moving: ScheduleItem | null;
  movingMinutes: number;
  onPick: (day: Date) => void;
}) {
  const summary = summarizeDay(items, day);
  // Al mover: días con algún hueco (de 7:00 a 23:00) donde cabe el bloque.
  const fits =
    moving &&
    freeGaps(segmentsForDay(items, day), 7 * 60, 23 * 60, moving.id).some(
      (gap) => gap.end - gap.start >= movingMinutes,
    );
  const [first, ...rest] = summary.exams;
  return (
    <button
      type="button"
      className="schedule-day"
      data-level={summary.level}
      data-today={today || undefined}
      data-fits={fits || undefined}
      aria-pressed={selected}
      aria-label={dayAria(day, summary.busyMinutes, summary.exams)}
      onClick={() => onPick(day)}
    >
      <span className="schedule-day-name">
        {new Intl.DateTimeFormat("es-ES", { weekday: "short" }).format(day).replace(".", "")}
      </span>
      <strong className="schedule-day-number">{day.getDate()}</strong>
      <span className="schedule-day-hours">
        {summary.busyMinutes ? formatHours(summary.busyMinutes).replace(" min", "′") : "·"}
      </span>
      {first ? (
        <span className="schedule-exam-chip" title={itemLabel(first)}>
          📝<span className="schedule-exam-text">{examName(first)}</span>
          {rest.length ? <span>+{rest.length}</span> : null}
        </span>
      ) : null}
    </button>
  );
}

function MonthCell({
  day,
  items,
  outside,
  today,
  selected,
  onPick,
}: {
  day: Date;
  items: ScheduleItem[];
  outside: boolean;
  today: boolean;
  selected: boolean;
  onPick: (day: Date) => void;
}) {
  const summary = summarizeDay(items, day);
  return (
    <button
      type="button"
      className="schedule-month-day"
      data-level={summary.level}
      data-outside={outside || undefined}
      data-today={today || undefined}
      aria-pressed={selected}
      aria-label={dayAria(day, summary.busyMinutes, summary.exams)}
      onClick={() => onPick(day)}
    >
      <span>{day.getDate()}</span>
      {summary.exams.length ? <span className="schedule-month-exam">📝</span> : null}
    </button>
  );
}

function LoadLegend() {
  return (
    <div className="schedule-legend" aria-hidden>
      <span data-level="low">Menos de 3 h</span>
      <span data-level="mid">3–6 h</span>
      <span data-level="high">Más de 6 h</span>
      <span data-level="exam">📝 Examen</span>
    </div>
  );
}

// ---------- Línea de tiempo del día ----------

function DayTimeline({
  day,
  items,
  loading,
  moving,
  onAdd,
  onOpen,
  onLongPress,
  onMoveIntoGap,
}: {
  day: Date;
  items: ScheduleItem[];
  loading: boolean;
  moving: ScheduleItem | null;
  onAdd: (start: number, end: number) => void;
  onOpen: (item: ScheduleItem) => void;
  onLongPress: (item: ScheduleItem) => void;
  onMoveIntoGap: (gap: { start: number; end: number }, tapped: number) => void;
}) {
  const segments = useMemo(() => segmentsForDay(items, day), [items, day]);
  const summary = summarizeDay(items, day);
  // Se ve de 7:00 a 23:00, ampliado si hay algo antes o después.
  const rangeStart = Math.min(7 * 60, ...segments.map((s) => Math.floor(s.start / 60) * 60));
  const rangeEnd = Math.max(23 * 60, ...segments.map((s) => Math.ceil(s.end / 60) * 60));
  const top = (minute: number) => ((minute - rangeStart) / 60) * HOUR_PX;
  const hours = Array.from(
    { length: (rangeEnd - rangeStart) / 60 + 1 },
    (_, index) => rangeStart + index * 60,
  );
  // Al mover, el evento que se mueve no cuenta como ocupado si es de este mismo día.
  const ignoreId = moving?.id;
  const gaps = freeGaps(segments, rangeStart, rangeEnd, ignoreId);
  const movingMinutes = moving
    ? Math.round(
        (new Date(moving.ends_at).getTime() - new Date(moving.starts_at).getTime()) / 60_000,
      )
    : 0;
  const isToday = sameDay(day, new Date());
  const now = useNowMinute();

  return (
    <section className="mt-5">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{isToday ? "Hoy" : "Día"}</p>
          <h2 className="section-title first-letter:uppercase">{longDay(day)}</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          {summary.busyMinutes ? `${formatHours(summary.busyMinutes)} ocupadas` : "Día libre"}
        </p>
      </div>
      {!loading && !segments.length && !moving ? (
        <p className="mb-3 text-sm text-muted-foreground">
          Pulsa en cualquier hora libre para añadir algo.
        </p>
      ) : null}
      <div className="schedule-timeline surface-card">
        <div className="relative" style={{ height: top(rangeEnd) }}>
          {hours.map((minute) => (
            <div key={minute} className="schedule-hour" style={{ top: top(minute) }}>
              <span>{String(minute / 60).padStart(2, "0")}:00</span>
            </div>
          ))}
          {gaps.map((gap) => (
            <button
              key={`gap-${gap.start}`}
              type="button"
              className={cn(
                "schedule-gap",
                moving &&
                  (gap.end - gap.start >= movingMinutes
                    ? "schedule-gap-moving schedule-gap-fits"
                    : "schedule-gap-short"),
              )}
              style={{ top: top(gap.start), height: top(gap.end) - top(gap.start) }}
              aria-label={`${moving ? "Mover aquí" : "Añadir"}: hueco de ${minuteLabel(gap.start)} a ${minuteLabel(gap.end)}`}
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                // Con teclado (sin posición del dedo) se toma el inicio del hueco.
                const offset = event.clientY ? event.clientY - rect.top : 0;
                const tapped = gap.start + (offset / HOUR_PX) * 60;
                const realGap =
                  gapAt(segments, Math.max(gap.start, Math.floor(tapped)), ignoreId) ?? gap;
                if (moving) {
                  onMoveIntoGap(realGap, tapped);
                  return;
                }
                const slot = suggestSlot(realGap, tapped);
                onAdd(slot.start, slot.end);
              }}
            >
              {gap.end - gap.start >= 45 ? (
                <span>
                  {moving
                    ? gap.end - gap.start >= movingMinutes
                      ? "Mover aquí"
                      : "No cabe"
                    : "+ Libre"}{" "}
                  · {formatHours(gap.end - gap.start)}
                </span>
              ) : null}
            </button>
          ))}
          {segments.map((segment) => (
            <TimelineBlock
              key={segment.item.id}
              segment={segment}
              top={top(segment.start)}
              height={Math.max(top(segment.end) - top(segment.start), 24)}
              dimmed={segment.item.id === moving?.id}
              onOpen={onOpen}
              onLongPress={onLongPress}
            />
          ))}
          {isToday && now >= rangeStart && now <= rangeEnd ? (
            <div className="schedule-now" style={{ top: top(now) }} aria-hidden>
              <span>Ahora</span>
            </div>
          ) : null}
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        Toca un evento para editarlo · mantenlo pulsado para moverlo
      </p>
    </section>
  );
}

function TimelineBlock({
  segment,
  top,
  height,
  dimmed,
  onOpen,
  onLongPress,
}: {
  segment: DaySegment;
  top: number;
  height: number;
  dimmed: boolean;
  onOpen: (item: ScheduleItem) => void;
  onLongPress: (item: ScheduleItem) => void;
}) {
  const { item } = segment;
  const press = useLongPress(
    () => onLongPress(item),
    () => onOpen(item),
  );
  const info = kindInfo(item.kind);
  const compact = height < 48;
  return (
    <button
      type="button"
      className={cn("schedule-block", compact && "schedule-block-compact", dimmed && "opacity-40")}
      data-kind={item.kind}
      style={{ top, height }}
      aria-label={`${itemLabel(item)}, de ${formatTime(item.starts_at)} a ${formatTime(item.ends_at)}`}
      onContextMenu={(event) => {
        event.preventDefault();
        onLongPress(item);
      }}
      {...press}
    >
      <span className="schedule-block-emoji" aria-hidden>
        {info.emoji}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <strong className="block truncate">{itemLabel(item)}</strong>
        {!compact ? (
          <span className="block truncate text-xs opacity-80">
            {formatTime(item.starts_at)} – {formatTime(item.ends_at)}
            {item.notes ? ` · ${item.notes}` : ""}
          </span>
        ) : null}
      </span>
      {compact ? (
        <span className="shrink-0 text-xs opacity-80">{formatTime(item.starts_at)}</span>
      ) : null}
    </button>
  );
}

/** Pulsación larga (500 ms) en táctil y ratón; un toque normal llama a onShort. */
function useLongPress(onLong: () => void, onShort: () => void) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  return {
    onPointerDown: (event: ReactPointerEvent) => {
      fired.current = false;
      origin.current = { x: event.clientX, y: event.clientY };
      clear();
      timer.current = window.setTimeout(() => {
        fired.current = true;
        navigator.vibrate?.(15);
        onLong();
      }, 500);
    },
    onPointerMove: (event: ReactPointerEvent) => {
      const start = origin.current;
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) clear();
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onClick: () => {
      if (fired.current) {
        fired.current = false;
        return;
      }
      onShort();
    },
  };
}

function useNowMinute() {
  const [now, setNow] = useState(() => minutesInto(new Date(), new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setNow(minutesInto(new Date(), new Date())), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function freeGaps(segments: DaySegment[], from: number, to: number, ignoreId?: string) {
  const gaps: Array<{ start: number; end: number }> = [];
  let cursor = from;
  for (const segment of segments) {
    if (segment.item.id === ignoreId) continue;
    if (segment.start > cursor) gaps.push({ start: cursor, end: Math.min(segment.start, to) });
    cursor = Math.max(cursor, segment.end);
  }
  if (cursor < to) gaps.push({ start: cursor, end: to });
  return gaps.filter((gap) => gap.end - gap.start >= 5);
}

// ---------- Formulario ----------

function ItemDialog({ draft, onClose }: { draft: Draft | null; onClose: () => void }) {
  const { addItem, updateItem, subjects, saveSubject } = useSchedule();
  const [kind, setKind] = useState<ScheduleKind>("study");
  const [subjectId, setSubjectId] = useState("");
  const [term, setTerm] = useState<Term | "">("");
  const [newSubject, setNewSubject] = useState("");
  const [newPeriodType, setNewPeriodType] = useState<PeriodType>("cuatrimestre");
  const [addingSubject, setAddingSubject] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // Bloqueo inmediato contra el doble toque; se desbloquea al abrir, no al terminar.
  const savingRef = useRef(false);
  const open = Boolean(draft);
  useEffect(() => {
    if (!draft) return;
    savingRef.current = false;
    setSaving(false);
    setError("");
    setKind(draft.item?.kind ?? "study");
    setSubjectId(draft.item?.subject_id ?? "");
    setTerm((draft.item?.term as Term | null) ?? "");
    setNewSubject("");
  }, [draft]);

  const selectedSubject = subjects.find((subject) => subject.id === subjectId);

  /** Al cambiar de asignatura se vuelve a elegir el periodo (las anuales no tienen que elegir). */
  function chooseSubject(id: string, type?: string) {
    setSubjectId(id);
    const periodType = type ?? subjects.find((subject) => subject.id === id)?.period_type;
    setTerm(periodType === "anual" ? "anual" : "");
  }

  async function quickAddSubject() {
    const name = newSubject.trim();
    if (!name || addingSubject) return;
    setAddingSubject(true);
    try {
      const created = await saveSubject({
        name,
        emoji: null,
        color: null,
        period_type: newPeriodType,
      });
      chooseSubject(created.id, created.period_type);
      setNewSubject("");
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo crear la asignatura."));
    } finally {
      setAddingSubject(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || savingRef.current) return;
    const data = new FormData(event.currentTarget);
    const date = String(data.get("date"));
    const startsAt = new Date(`${date}T${String(data.get("start"))}`);
    let endsAt = new Date(`${date}T${String(data.get("end"))}`);
    // "De 22:00 a 01:00" acaba al día siguiente.
    if (endsAt <= startsAt) endsAt = addDays(endsAt, 1);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      setError("Revisa la fecha y las horas.");
      return;
    }
    if (kind === "exam" && !subjectId) {
      setError("Elige la asignatura del examen.");
      return;
    }
    const isAnnual = selectedSubject?.period_type === "anual";
    if (kind === "exam" && !term && !isAnnual) {
      setError("Elige a qué periodo cuenta el examen.");
      return;
    }
    const weightRaw = String(data.get("weight") ?? "")
      .replace(",", ".")
      .trim();
    const weight = weightRaw ? Number(weightRaw) : null;
    if (weight !== null && (!Number.isFinite(weight) || weight <= 0 || weight > 100)) {
      setError("El peso tiene que estar entre 1 y 100 %.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError("");
    const input = {
      kind,
      title: String(data.get("title") ?? ""),
      startsAt,
      endsAt,
      notes: String(data.get("notes") ?? ""),
      subjectId: subjectId || null,
      // Las asignaturas anuales no se dividen: siempre cuentan para el año entero.
      term: isAnnual ? "anual" : term || null,
      weight,
    };
    try {
      if (draft.item) await updateItem(draft.item.id, input);
      else await addItem(input);
      onClose();
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo guardar."));
      savingRef.current = false;
      setSaving(false);
    }
  }

  const placeholder: Record<ScheduleKind, string> = {
    study: "Anatomía, tema 4",
    exam: "Parcial 1",
    practice: "Hospital",
    work: "Telefónica",
    personal: "Gimnasio",
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="rounded-3xl">
        {draft ? (
          <form onSubmit={save} key={draft.item?.id ?? `${dayKey(draft.day)}-${draft.start}`}>
            <DialogHeader>
              <DialogTitle className="font-display">
                {draft.item ? "Editar" : "Añadir"} · {longDay(draft.day)}
              </DialogTitle>
              <DialogDescription>Solo lo ves tú.</DialogDescription>
            </DialogHeader>
            <div className="mt-5 grid min-w-0 gap-4 [&>*]:min-w-0">
              <div className="schedule-kinds" role="radiogroup" aria-label="Tipo">
                {SCHEDULE_KINDS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={kind === option.id}
                    data-kind={option.id}
                    className="schedule-kind"
                    onClick={() => setKind(option.id)}
                  >
                    <span aria-hidden>{option.emoji}</span>
                    {option.label}
                  </button>
                ))}
              </div>
              {kind === "exam" ? (
                <div className="schedule-exam-fields">
                  <div className="grid gap-1.5">
                    <Label htmlFor="schedule-subject">Asignatura</Label>
                    {subjects.length ? (
                      <select
                        id="schedule-subject"
                        className="schedule-select"
                        value={subjectId}
                        onChange={(event) => chooseSubject(event.target.value)}
                      >
                        <option value="">Elige una asignatura…</option>
                        {subjects.map((subject) => (
                          <option key={subject.id} value={subject.id}>
                            {subject.emoji ? `${subject.emoji} ` : ""}
                            {subject.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Aún no tienes asignaturas. Crea la primera aquí mismo:
                      </p>
                    )}
                    <div className="flex min-w-0 gap-2">
                      <select
                        aria-label="Cómo va la nueva asignatura"
                        className="schedule-select shrink-0"
                        style={{ width: "5.6rem" }}
                        value={newPeriodType}
                        onChange={(event) => setNewPeriodType(event.target.value as PeriodType)}
                      >
                        {PERIOD_TYPES.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.id === "cuatrimestre"
                              ? "Cuatri."
                              : option.id === "trimestre"
                                ? "Trim."
                                : "Anual"}
                          </option>
                        ))}
                      </select>
                      <Input
                        className="min-w-0 flex-1"
                        aria-label="Nueva asignatura"
                        placeholder="Nueva asignatura"
                        maxLength={60}
                        value={newSubject}
                        onChange={(event) => setNewSubject(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void quickAddSubject();
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={!newSubject.trim() || addingSubject}
                        onClick={() => void quickAddSubject()}
                      >
                        Añadir
                      </Button>
                    </div>
                  </div>
                  <div
                    className={
                      selectedSubject?.period_type === "anual"
                        ? "grid gap-2"
                        : "grid grid-cols-2 gap-2"
                    }
                  >
                    {selectedSubject?.period_type === "anual" ? null : (
                      <div className="grid gap-1.5">
                        <Label htmlFor="schedule-term">Cuenta para</Label>
                        <select
                          id="schedule-term"
                          className="schedule-select"
                          value={term}
                          disabled={!selectedSubject}
                          onChange={(event) => setTerm(event.target.value as Term)}
                        >
                          <option value="">
                            {selectedSubject ? "Elige…" : "Primero la asignatura"}
                          </option>
                          {selectedSubject
                            ? termOptions(selectedSubject.period_type).map((key) => (
                                <option key={key} value={key}>
                                  {termLabel(key, selectedSubject.period_type)}
                                </option>
                              ))
                            : null}
                        </select>
                      </div>
                    )}
                    <div className="grid gap-1.5">
                      <Label htmlFor="schedule-weight">Peso (opcional)</Label>
                      <div className="relative">
                        <Input
                          id="schedule-weight"
                          name="weight"
                          inputMode="decimal"
                          placeholder="40"
                          defaultValue={draft.item?.weight ?? ""}
                          className="pr-8"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
              <div className="grid gap-1.5">
                <Label htmlFor="schedule-title">
                  {kind === "exam" ? "Nombre del examen (opcional)" : "Nombre (opcional)"}
                </Label>
                <Input
                  id="schedule-title"
                  name="title"
                  maxLength={80}
                  placeholder={placeholder[kind]}
                  defaultValue={draft.item?.title ?? ""}
                />
              </div>
              <div className="grid grid-cols-[1.3fr_1fr_1fr] gap-2 [&>*]:min-w-0 [&_input]:min-w-0">
                <div className="grid gap-1.5">
                  <Label htmlFor="schedule-date">Día</Label>
                  <Input
                    id="schedule-date"
                    name="date"
                    type="date"
                    defaultValue={dayKey(draft.day)}
                    required
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="schedule-start">Desde</Label>
                  <Input
                    id="schedule-start"
                    name="start"
                    type="time"
                    step={300}
                    defaultValue={minuteLabel(draft.start)}
                    required
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="schedule-end">Hasta</Label>
                  <Input
                    id="schedule-end"
                    name="end"
                    type="time"
                    step={300}
                    defaultValue={minuteLabel(draft.end % 1440)}
                    required
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="schedule-notes">Notas</Label>
                <Textarea
                  id="schedule-notes"
                  name="notes"
                  maxLength={1000}
                  placeholder="Algo que recordar"
                  defaultValue={draft.item?.notes ?? ""}
                />
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <DialogFooter className="mt-6 gap-2">
              {draft.item ? <DeleteButton item={draft.item} onDone={onClose} /> : null}
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando…" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function DeleteButton({ item, onDone }: { item: ScheduleItem | null; onDone: () => void }) {
  const { deleteItem } = useSchedule();
  return (
    <Button
      type="button"
      variant="ghost"
      className="text-destructive"
      onClick={() => {
        if (!item || !window.confirm(`¿Eliminar «${itemLabel(item)}»?`)) return;
        run(deleteItem(item.id), "No se pudo eliminar.");
        onDone();
      }}
    >
      <Trash2 />
      Eliminar
    </Button>
  );
}

function ConfirmMoveFooter({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: PendingMove | null;
  onCancel: () => void;
  onConfirm: (pending: PendingMove) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);
  useEffect(() => {
    if (!pending) return;
    savingRef.current = false;
    setSaving(false);
    setError("");
  }, [pending]);
  return (
    <>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          disabled={saving}
          onClick={async () => {
            if (!pending || savingRef.current) return;
            savingRef.current = true;
            setSaving(true);
            try {
              await onConfirm(pending);
            } catch (caught) {
              setError(friendlyError(caught, "No se pudo mover."));
              savingRef.current = false;
              setSaving(false);
            }
          }}
        >
          {saving ? "Moviendo…" : "Mover"}
        </Button>
      </DialogFooter>
    </>
  );
}

// ---------- Inicio ----------

/** Bloque de Inicio: lo que tengo hoy y la cuenta atrás del próximo examen. */
export function HomeScheduleCard() {
  const { items } = useSchedule();
  const today = startOfDay(new Date());
  const now = new Date();
  const segments = segmentsForDay(items, today);
  const current = segments.find(
    (s) => new Date(s.item.starts_at) <= now && new Date(s.item.ends_at) > now,
  );
  const next = segments.find((s) => new Date(s.item.starts_at) > now);
  const nextExam = items.find((item) => item.kind === "exam" && new Date(item.ends_at) > now);

  return (
    <Link to="/horario" className="surface-card block transition-transform hover:-translate-y-0.5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Mi día</p>
          <h2 className="section-title">
            {segments.length
              ? `${segments.length} ${segments.length === 1 ? "cosa" : "cosas"} hoy`
              : "Hoy lo tienes libre"}
          </h2>
        </div>
        <ChevronRight className="size-5 text-muted-foreground" />
      </div>
      {nextExam ? <ExamCountdown exam={nextExam} /> : null}
      {segments.length ? (
        <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
          {segments.map(({ item }) => (
            <li
              key={item.id}
              className={cn("schedule-home-row", new Date(item.ends_at) <= now && "opacity-50")}
              data-kind={item.kind}
            >
              <span className="schedule-home-time">
                {formatTime(item.starts_at)}
                <small>{formatTime(item.ends_at)}</small>
              </span>
              <span aria-hidden>{kindInfo(item.kind).emoji}</span>
              <span className="min-w-0 flex-1 truncate font-bold">{itemLabel(item)}</span>
              {item.id === current?.item.id ? (
                <span className="schedule-home-tag">Ahora</span>
              ) : item.id === next?.item.id && !current ? (
                <span className="schedule-home-tag schedule-home-tag-next">Lo siguiente</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </Link>
  );
}

function ExamCountdown({ exam }: { exam: ScheduleItem }) {
  const start = new Date(exam.starts_at);
  const days = Math.round(
    (startOfDay(start).getTime() - startOfDay(new Date()).getTime()) / 86_400_000,
  );
  const when =
    days <= 0
      ? `hoy a las ${formatTime(start)}`
      : days === 1
        ? `mañana a las ${formatTime(start)}`
        : `en ${days} días`;
  return (
    <div className="schedule-countdown">
      <span aria-hidden>📝</span>
      <span className="min-w-0 flex-1">
        <strong className="block truncate">{examName(exam)}</strong>
        <span className="text-xs">{longDay(start)}</span>
      </span>
      <strong className="shrink-0 text-right">{when}</strong>
    </div>
  );
}

// ---------- Objetivo semanal ----------

/** "🎯 Objetivo: 22 h". Se guarda en el perfil y vale para las próximas semanas hasta cambiarlo. */
function WeeklyGoalButton() {
  const { profile, updateStudySettings } = useCouple();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const goal = profile?.weekly_goal_hours ?? null;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const text = value.trim();
    const hours = text ? Number(text) : null;
    if (hours !== null && (!Number.isInteger(hours) || hours < 1 || hours > 100)) {
      setError("Pon un número de horas entre 1 y 100.");
      return;
    }
    setSaving(true);
    try {
      await updateStudySettings({ weekly_goal_hours: hours });
      setOpen(false);
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo guardar."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setValue(goal ? String(goal) : "");
          setError("");
        }
      }}
    >
      <PopoverTrigger asChild>
        <button type="button" className="schedule-goal-btn">
          🎯 Objetivo: {goal ? `${goal} h` : "—"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 rounded-2xl">
        <form onSubmit={save} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="weekly-goal">Horas de estudio por semana</Label>
            <Input
              id="weekly-goal"
              inputMode="numeric"
              placeholder="30"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Se mantiene las próximas semanas hasta que lo cambies.
            </p>
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando…" : "Guardar"}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

// ---------- Utilidades de texto ----------

function minuteLabel(minutes: number) {
  const clamped = Math.max(0, Math.min(minutes, 1439));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

function longDay(day: Date) {
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(day);
}

function weekTitle(first: Date, last: Date) {
  const month = (date: Date) =>
    new Intl.DateTimeFormat("es-ES", { month: "short" }).format(date).replace(".", "");
  return first.getMonth() === last.getMonth()
    ? `${first.getDate()} – ${last.getDate()} ${month(last)} ${last.getFullYear()}`
    : `${first.getDate()} ${month(first)} – ${last.getDate()} ${month(last)} ${last.getFullYear()}`;
}

function dayAria(day: Date, busy: number, exams: ScheduleItem[]) {
  const parts = [longDay(day), busy ? `${formatHours(busy)} ocupadas` : "libre"];
  if (exams.length) parts.push(exams.map((exam) => itemLabel(exam)).join(", "));
  return parts.join(", ");
}
