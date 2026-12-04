import { useNavigate, useRouterState } from "@tanstack/react-router";
import { MoveRight, Trash2 } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCouple } from "@/lib/couple-store";
import { friendlyError } from "@/lib/errors";
import { conflictKey, planEventSync, type EventConflict } from "@/lib/event-sync";
import { formatTime, itemLabel, kindInfo, type ScheduleItem } from "@/lib/schedule";
import { useSchedule } from "@/lib/schedule-store";
import { cn } from "@/lib/utils";

type EventConflictsStore = {
  /** Eventos que chocan con el horario y aún no están metidos (también los de "Más tarde"). */
  pending: EventConflict[];
  /** Vuelve a abrir el aviso de un evento (o del primero pendiente). */
  review: (eventId?: string) => void;
};

const EventConflictsContext = createContext<EventConflictsStore>({
  pending: [],
  review: () => undefined,
});

export function useEventConflicts() {
  return useContext(EventConflictsContext);
}

/**
 * Mete los eventos de la agenda en "Mi horario" y avisa cuando chocan con algo.
 * Va montado en la raíz: así funciona igual para quien crea el evento (al guardarlo) y para
 * la pareja (al abrir la app), sin importar en qué pantalla esté.
 */
export function EventConflictsProvider({ children }: { children: ReactNode }) {
  const { user, events, loading: coupleLoading } = useCouple();
  const {
    items,
    loading: scheduleLoading,
    linkEvent,
    updateLinked,
    deleteItem,
    moveRequest,
    setMoveRequest,
  } = useSchedule();
  const navigate = useNavigate();
  const myId = user?.id ?? null;
  const ready = Boolean(myId) && !coupleLoading && !scheduleLoading;

  const plan = useMemo(
    () => (myId ? planEventSync(events, items, myId) : null),
    [events, items, myId],
  );

  // Cambios sin choques: se hacen solos, uno detrás de otro.
  const running = useRef(false);
  const failed = useRef(new Set<string>());
  useEffect(() => {
    if (!ready || !plan || running.current) return;
    const tasks: Array<{ key: string; run: () => Promise<void> }> = [
      ...plan.insert.map(({ event, range }) => ({
        key: `insert:${event.id}@${range.start.getTime()}`,
        run: () => linkEvent(event.id, range.title, range.start, range.end),
      })),
      ...plan.update.map(({ item, range }) => ({
        key: `update:${item.id}@${range.start.getTime()}-${range.end.getTime()}`,
        run: () => updateLinked(item.id, range.title, range.start, range.end),
      })),
      ...plan.remove.map((item) => ({
        key: `remove:${item.id}`,
        run: () => deleteItem(item.id),
      })),
    ].filter((task) => !failed.current.has(task.key));
    if (!tasks.length) return;
    running.current = true;
    void (async () => {
      for (const task of tasks) {
        try {
          await task.run();
        } catch (error) {
          // No se reintenta en bucle: si falla (por ejemplo, el otro móvil ya lo hizo), se deja.
          failed.current.add(task.key);
          console.warn("[eventos→horario]", task.key, error);
        }
      }
      running.current = false;
    })();
  }, [ready, plan, linkEvent, updateLinked, deleteItem]);

  // Si se sale de "Mi horario" sin terminar de mover, se olvida la petición y vuelve el aviso.
  // (No se hace al desmontar la pantalla: en desarrollo React la monta dos veces.)
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current === "/horario" && pathname !== "/horario" && moveRequest) {
      setMoveRequest(null);
    }
    previousPath.current = pathname;
  }, [pathname, moveRequest, setMoveRequest]);

  // "Más tarde": no vuelve a salir solo hasta que se abra la app otra vez o el evento cambie de
  // hora. Se puede volver a él desde Mi horario o la Agenda (review).
  const [snoozed, setSnoozed] = useState<Set<string>>(() => new Set());
  const [focused, setFocused] = useState<string | null>(null);
  const pending = useMemo(() => (ready ? (plan?.conflicts ?? []) : []), [ready, plan]);
  const visible = pending.filter((item) => !snoozed.has(conflictKey(item)));
  const conflict = !moveRequest
    ? (visible.find((item) => conflictKey(item) === focused) ?? visible[0] ?? null)
    : null;

  const store = useMemo<EventConflictsStore>(
    () => ({
      pending,
      review: (eventId) => {
        const target = eventId ? pending.find((item) => item.event.id === eventId) : pending[0];
        if (!target) return;
        const key = conflictKey(target);
        setFocused(key);
        setSnoozed((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
      },
    }),
    [pending],
  );

  return (
    <EventConflictsContext.Provider value={store}>
      {children}
      <Dialog
        open={Boolean(conflict)}
        onOpenChange={(open) => {
          if (!open && conflict)
            setSnoozed((current) => new Set(current).add(conflictKey(conflict)));
        }}
      >
        <DialogContent
          className="max-w-md rounded-3xl"
          // Sin foco automático: si no, el primer "Quitar" sale remarcado como si estuviera elegido.
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          {conflict ? (
            <ConflictBody
              key={conflictKey(conflict)}
              conflict={conflict}
              myId={myId}
              onRemove={(item) => deleteItem(item.id)}
              onMove={(item) => {
                setMoveRequest({
                  itemId: item.id,
                  blocker: {
                    eventId: conflict.event.id,
                    title: conflict.range.title,
                    start: conflict.range.start,
                    end: conflict.range.end,
                  },
                });
                void navigate({ to: "/horario" });
              }}
              onLater={() => setSnoozed((current) => new Set(current).add(conflictKey(conflict)))}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </EventConflictsContext.Provider>
  );
}

function ConflictBody({
  conflict,
  myId,
  onRemove,
  onMove,
  onLater,
}: {
  conflict: EventConflict;
  myId: string | null;
  onRemove: (item: ScheduleItem) => Promise<void>;
  onMove: (item: ScheduleItem) => void;
  onLater: () => void;
}) {
  const { event, range, blocking } = conflict;
  const { partner } = useCouple();
  const fromPartner = event.created_by !== myId;
  const day = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(range.start);
  const hasExam = blocking.some((item) => item.kind === "exam");

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display">⚠️ «{range.title}» choca con tu horario</DialogTitle>
        <DialogDescription>
          {fromPartner
            ? `Plan de los dos, creado por ${partner?.display_name ?? "tu pareja"}. `
            : ""}
          <span className="first-letter:uppercase">{day}</span>, de {formatTime(range.start)} a{" "}
          {formatTime(range.end)}. Para meterlo en tu horario, quita o mueve lo que hay:
        </DialogDescription>
      </DialogHeader>
      {hasExam ? (
        <p className="event-conflict-exam-warning">📝 Ojo: a esa hora tienes un examen.</p>
      ) : null}
      <ul className="mt-2 grid gap-2">
        {blocking.map((item) => (
          <ConflictRow key={item.id} item={item} onRemove={onRemove} onMove={onMove} />
        ))}
      </ul>
      <DialogFooter className="mt-4">
        <Button variant="ghost" onClick={onLater}>
          Más tarde
        </Button>
      </DialogFooter>
    </>
  );
}

function ConflictRow({
  item,
  onRemove,
  onMove,
}: {
  item: ScheduleItem;
  onRemove: (item: ScheduleItem) => Promise<void>;
  onMove: (item: ScheduleItem) => void;
}) {
  const exam = item.kind === "exam";
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Bloqueo inmediato contra el doble toque (regla del proyecto).
  const busyRef = useRef(false);

  async function remove() {
    if (exam && !confirming) {
      setConfirming(true);
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      await onRemove(item);
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo quitar."));
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <li
      className={cn("event-conflict-row", exam && "event-conflict-row-exam")}
      data-kind={item.kind}
    >
      <p className="text-sm font-bold">
        <span aria-hidden>{kindInfo(item.kind).emoji}</span> {itemLabel(item)}
        <span className="ml-1 font-normal text-muted-foreground">
          {formatTime(item.starts_at)}–{formatTime(item.ends_at)}
        </span>
      </p>
      {item.event_id ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Es otro evento de la agenda: cambia la hora de uno de los dos.
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={confirming ? "destructive" : "secondary"}
            disabled={busy}
            onClick={() => void remove()}
          >
            <Trash2 />
            {busy ? "Quitando…" : confirming ? "Sí, quitar el examen" : "Quitar"}
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => onMove(item)}>
            <MoveRight />
            Mover
          </Button>
        </div>
      )}
      {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : null}
    </li>
  );
}
