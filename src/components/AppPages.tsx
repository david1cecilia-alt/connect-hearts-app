import { NotificationBell } from "@/components/NotificationBell";
import { StudySettingsCard } from "@/components/StudySettingsCard";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import juntosImage from "@/assets/juntos.webp";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  ChevronRight,
  Heart,
  LogOut,
  Pencil,
  Plus,
  ShieldCheck,
  Smile,
  Trash2,
  Phone,
  UserRound,
} from "lucide-react";
import { HomeScheduleCard } from "@/components/Schedule";
import { AppShell } from "./AppShell";
import { Character } from "./Character";
import { NotificationsCard } from "./NotificationsCard";
import { AlertSoundCard } from "./AlertSoundCard";
import { StickerPicker } from "./StickerPicker";
import { NextSpecialDateCard, SpecialDatesSection } from "./SpecialDates";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "./ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "./ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "./ai-elements/prompt-input";
import { moodLabel, moods, type CharacterId, type MoodId } from "@/lib/couple-data";
import { charactersFor, isFeminine, memberFromEmail, MEMBERS, partnerOf } from "@/lib/members";
import { parseSticker, pushRecent, stickerUrl } from "@/lib/stickers";
import { friendlyError, notifyError, run } from "@/lib/errors";

/** ¿Ese miembro usa femenino? Para poner los estados en femenino. */
function isFemale(email?: string | null) {
  return isFeminine(memberFromEmail(email));
}
import { type EventInput, useCouple } from "@/lib/couple-store";
import { useEventConflicts } from "@/components/EventConflicts";
import { cn } from "@/lib/utils";
import type { Tables } from "@/integrations/supabase/types";

type SharedEvent = Tables<"events">;

function relativeTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 45) return "ahora";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(
    new Date(value),
  );
}

function LoadingPage() {
  const { loading, error, refresh } = useCouple();
  // Si la carga falló, se dice y se puede reintentar (antes se quedaba aquí para siempre).
  if (!loading && error) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="max-w-sm text-center">
          <Heart className="mx-auto size-10 text-primary" />
          <p className="mt-3 font-display text-lg font-bold">
            No hemos podido cargar nuestro espacio
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          <Button className="mt-5" onClick={() => void refresh()}>
            Reintentar
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="grid min-h-screen place-items-center">
      <p className="font-display font-bold text-primary">Acercando nuestros corazones…</p>
    </div>
  );
}

export function HomePage() {
  const store = useCouple();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [sendingAlert, setSendingAlert] = useState(false);
  const sendingAlertRef = useRef(false);
  // Se desbloquea al volver a abrir la confirmación (no durante la animación de cierre).
  useEffect(() => {
    if (!confirmOpen) return;
    sendingAlertRef.current = false;
    setSendingAlert(false);
  }, [confirmOpen]);
  if (store.loading) return <LoadingPage />;
  // Sin datos por un fallo de carga no es lo mismo que no tener pareja: no se ofrece crearla.
  if (store.error && (!store.profile || !store.couple)) return <LoadingPage />;
  if (!store.profile || !store.couple) return <WelcomePage />;
  const nextEvent = store.events.find((event) => new Date(event.starts_at).getTime() >= Date.now());
  return (
    <AppShell>
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold sm:text-4xl">
              Hola, <span className="text-primary">{store.profile.display_name}</span>.
            </h1>
            <p className="mt-1 text-muted-foreground">Así está nuestro pequeño mundo hoy.</p>
          </div>
          <NotificationBell />
        </div>
        {notice ? (
          <div className="mb-4 rounded-3xl bg-secondary px-4 py-3 text-sm font-bold text-secondary-foreground">
            {notice}
          </div>
        ) : null}
        <section className="couple-stage">
          <PersonCard
            label="Tú"
            name={store.profile.display_name}
            ownerId={store.profile.id}
            character={store.profile.character}
            mood={store.profile.mood}
            time={`${moodLabel(store.profile.mood, isFemale(store.user?.email))} · ${relativeTime(store.profile.mood_changed_at)}`}
          />
          <div className="connection-heart">
            <Heart className="size-5" fill="currentColor" />
          </div>
          {store.partner ? (
            <PersonCard
              label="Tu pareja"
              name={store.partner.display_name}
              ownerId={store.partner.id}
              character={store.partner.character}
              mood={store.partner.mood}
              time={`${moodLabel(store.partner.mood, !isFemale(store.user?.email))} · ${relativeTime(store.partner.mood_changed_at)}`}
            />
          ) : (
            <WaitingPartner code={store.couple.invite_code} />
          )}
          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogTrigger asChild>
              <Button className="companion-button" disabled={!store.partner}>
                <Heart fill="currentColor" />
                Necesito que estés conmigo
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-sm rounded-3xl border-0 bg-card">
              <DialogHeader>
                <div className="mx-auto mb-2 grid size-14 place-items-center rounded-full bg-secondary text-primary">
                  <Heart fill="currentColor" />
                </div>
                <DialogTitle className="text-center font-display text-xl">
                  ¿Avisamos a {store.partner?.display_name}?
                </DialogTitle>
                <DialogDescription className="text-center">
                  Recibirá un aviso cariñoso en su dispositivo.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-2">
                <DialogClose asChild>
                  <Button variant="outline">Ahora no</Button>
                </DialogClose>
                <Button
                  disabled={sendingAlert}
                  onClick={async () => {
                    // Un solo aviso por confirmación, aunque se pulse varias veces seguidas.
                    if (sendingAlertRef.current) return;
                    sendingAlertRef.current = true;
                    setSendingAlert(true);
                    try {
                      await store.sendCompanionAlert();
                      setNotice("Aviso enviado a tu pareja.");
                    } catch (error) {
                      setNotice(friendlyError(error, "No se pudo enviar."));
                    }
                    setConfirmOpen(false);
                  }}
                >
                  {sendingAlert ? "Enviando…" : "Enviar aviso"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </section>
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
          <section className="surface-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Cómo te sientes</p>
                <h2 className="section-title">Actualiza tu estado</h2>
              </div>
              <span className="text-xs text-muted-foreground">se guarda al instante</span>
            </div>
            <div
              role="radiogroup"
              aria-label="Tu estado de ánimo"
              className="mt-4 grid grid-cols-4 gap-2 sm:gap-3"
            >
              {moods.map((mood) => {
                const selected = store.profile?.mood === mood.id;
                return (
                  <button
                    key={mood.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-mood={mood.id}
                    className={cn("mood-tile", selected && "mood-tile-selected")}
                    onClick={() => run(store.setMood(mood.id), "No se pudo cambiar el estado.")}
                  >
                    <span className="mood-tile-face">
                      {store.profile ? (
                        <Character
                          id={store.profile.character}
                          mood={mood.id}
                          size="md"
                          animated={false}
                          ownerId={store.profile.id}
                          face
                        />
                      ) : null}
                      {selected ? (
                        <span className="mood-tile-check">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      ) : null}
                    </span>
                    <span className="mood-tile-label">
                      {moodLabel(mood.id, isFemale(store.user?.email))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
          <HomeScheduleCard />
          <Link
            to="/agenda"
            className="surface-card flex items-center gap-4 transition-transform hover:-translate-y-0.5"
          >
            <div className="event-icon">
              <CalendarPlus />
            </div>
            <div className="min-w-0 flex-1">
              <p className="eyebrow">Próximo evento</p>
              <h2 className="section-title truncate">{nextEvent?.title ?? "Aún no hay planes"}</h2>
              <p className="text-sm text-muted-foreground">
                {nextEvent
                  ? formatEventDate(nextEvent.starts_at)
                  : "Creemos nuestro primer evento compartido"}
              </p>
            </div>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Link>
        </div>
        <NextSpecialDateCard />
      </div>
    </AppShell>
  );
}

function PersonCard({
  label,
  name,
  character,
  mood,
  time,
  ownerId,
}: {
  label: string;
  name: string;
  character: CharacterId;
  mood: MoodId;
  time: string;
  ownerId: string;
}) {
  return (
    <div className="person-card">
      <p className="eyebrow">{label}</p>
      <Character id={character} mood={mood} size="xl" ownerId={ownerId} />
      <h2 className="font-display text-xl font-bold">{name}</h2>
      <span className="status-pill">{time}</span>
    </div>
  );
}
function WaitingPartner({ code }: { code: string }) {
  return (
    <div className="person-card">
      <p className="eyebrow">Tu pareja</p>
      <div className="grid h-[9.2rem] place-items-center">
        <Heart className="size-12 text-primary" />
      </div>
      <h2 className="font-display text-xl font-bold">Esperando</h2>
      <span className="status-pill">Código {code}</span>
    </div>
  );
}

export function CharacterPage() {
  const { profile, user, setCharacter, loading } = useCouple();
  const availableCharacters = charactersFor(memberFromEmail(user?.email));
  const navigate = useNavigate();
  const [previewMood, setPreviewMood] = useState<MoodId>("happy");
  if (loading || !profile) return <LoadingPage />;
  return (
    <AppShell title="Elige tu personaje" eyebrow="Los seis compañeros">
      <div className="mx-auto max-w-5xl">
        <p className="mb-5 max-w-2xl text-muted-foreground">
          Cada uno conserva su personalidad mientras cambia de expresión contigo.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {availableCharacters.map((character) => (
            <article
              key={character.id}
              className={cn(
                "character-card",
                profile.character === character.id && "character-card-selected",
              )}
            >
              <div className="flex items-start justify-between">
                <Character id={character.id} mood={previewMood} size="lg" ownerId={profile.id} />
                <span className="selection-check">
                  {profile.character === character.id ? <Check /> : null}
                </span>
              </div>
              <h2 className="mt-2 font-display text-xl font-bold">{character.name}</h2>
              <p className="text-sm text-muted-foreground">{character.personality}</p>
              <div className="mt-4 grid grid-cols-4 gap-1.5">
                {moods.map(({ id: mood }) => (
                  <Button
                    key={mood}
                    variant="ghost"
                    size="icon-sm"
                    className={cn(
                      "mini-expression",
                      previewMood === mood && "mini-expression-active",
                    )}
                    onMouseEnter={() => setPreviewMood(mood)}
                    onFocus={() => setPreviewMood(mood)}
                    onClick={() => setPreviewMood(mood)}
                    title={moodLabel(mood, isFemale(user?.email))}
                    aria-label={`Vista ${moodLabel(mood, isFemale(user?.email))}`}
                  >
                    <Character
                      id={character.id}
                      mood={mood}
                      size="sm"
                      animated={false}
                      ownerId={profile.id}
                    />
                    <span className="sr-only">Vista {moodLabel(mood, isFemale(user?.email))}</span>
                  </Button>
                ))}
              </div>
              <Button
                className="mt-4 w-full"
                variant={profile.character === character.id ? "secondary" : "default"}
                onClick={async () => {
                  try {
                    await setCharacter(character.id);
                    navigate({ to: "/estado" });
                  } catch (error) {
                    notifyError(error, "No se pudo cambiar el personaje.");
                  }
                }}
              >
                {profile.character === character.id ? "Seleccionado" : `Elegir a ${character.name}`}
              </Button>
            </article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

export function MoodPage() {
  const { profile, user, setMood, loading } = useCouple();
  if (loading || !profile) return <LoadingPage />;
  return (
    <AppShell title="¿Cómo estás?" eyebrow="Tu estado">
      <div className="mx-auto max-w-3xl xl:max-w-4xl">
        <Button asChild variant="ghost" className="mb-3 -ml-2">
          <Link to="/personajes">
            <ArrowLeft />
            Cambiar personaje
          </Link>
        </Button>
        <section className="surface-card text-center">
          <div className="flex justify-center">
            <Character id={profile.character} mood={profile.mood} size="xl" ownerId={profile.id} />
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold">
            {moodLabel(profile.mood, isFemale(user?.email))}
          </h2>
          <p className="text-sm text-muted-foreground">Tu personaje cambia contigo.</p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {moods.map((mood) => (
              <Button
                key={mood.id}
                variant="ghost"
                className={cn("state-choice", profile.mood === mood.id && "state-choice-active")}
                onClick={() => run(setMood(mood.id), "No se pudo cambiar el estado.")}
              >
                <Character
                  id={profile.character}
                  mood={mood.id}
                  size="md"
                  animated={false}
                  ownerId={profile.id}
                />
                <span>{moodLabel(mood.id, isFemale(user?.email))}</span>
              </Button>
            ))}
          </div>
          <Button asChild className="mt-6">
            <Link to="/">Guardar y volver al inicio</Link>
          </Button>
        </section>
      </div>
    </AppShell>
  );
}

export function AgendaPage() {
  const { events, profile, partner, addEvent, updateEvent, deleteEvent, loading } = useCouple();
  const { pending: pendingEvents, review: reviewEvent } = useEventConflicts();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SharedEvent | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // Bloqueo inmediato (el estado de React tarda un render): evita guardar dos veces
  // si se pulsa "Guardar" otra vez mientras se envía (pasaba en el móvil).
  const savingRef = useRef(false);
  // Se desbloquea al abrir el formulario, no al terminar: así un toque durante la
  // animación de cierre tampoco puede guardar otra vez.
  useEffect(() => {
    if (!open) return;
    savingRef.current = false;
    setSaving(false);
  }, [open]);
  if (loading || !profile) return <LoadingPage />;
  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const date = String(data.get("date"));
    const time = String(data.get("time"));
    const duration = Number(data.get("duration"));
    const input: EventInput = {
      title: String(data.get("title")).trim(),
      startsAt: new Date(`${date}T${time}`).toISOString(),
      durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : null,
      notes: String(data.get("notes") ?? "").trim(),
      // Solo quien creó el evento decide si es para los dos (a la pareja no le sale la casilla).
      forBoth:
        !editing || editing.created_by === profile?.id ? data.get("for_both") === "on" : undefined,
    };
    try {
      if (editing) await updateEvent(editing.id, input);
      else await addEvent(input);
      setOpen(false);
      setEditing(null);
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo guardar."));
      savingRef.current = false;
      setSaving(false);
    }
  }
  // Los planes de hoy siguen arriba todo el día; los anteriores van plegados, del más reciente al más antiguo.
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const upcoming = events.filter((event) => new Date(event.starts_at) >= todayStart);
  const past = events.filter((event) => new Date(event.starts_at) < todayStart).reverse();
  const myId = profile.id;
  const myName = profile.display_name;
  function renderEvent(event: SharedEvent) {
    return (
      <article key={event.id} className="event-row">
        <div className="event-date event-coral">
          <span>
            {new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric" }).format(
              new Date(event.starts_at),
            )}
          </span>
          <strong>
            {new Intl.DateTimeFormat("es-ES", {
              hour: "2-digit",
              minute: "2-digit",
            }).format(new Date(event.starts_at))}
          </strong>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">{event.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatEventDate(event.starts_at)}
            {event.duration_minutes ? ` · ${event.duration_minutes} min` : ""}
            {event.for_both ? " · Para los dos" : ""}
          </p>
          {event.notes ? <p className="mt-2 text-sm">{event.notes}</p> : null}
          {pendingEvents.some((item) => item.event.id === event.id) ? (
            <button
              type="button"
              className="event-pending-chip mt-2"
              onClick={() => reviewEvent(event.id)}
            >
              ⚠️ No está en tu horario · Resolver
            </button>
          ) : null}
          <p className="mt-2 text-xs text-muted-foreground">
            Creado por {event.created_by === myId ? myName : (partner?.display_name ?? "Tu pareja")}
          </p>
        </div>
        <div className="flex gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => {
              setEditing(event);
              setOpen(true);
            }}
          >
            <Pencil />
            <span className="sr-only">Editar evento</span>
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => {
              if (window.confirm("¿Eliminar este evento para los dos?"))
                run(deleteEvent(event.id), "No se pudo eliminar el evento.");
            }}
          >
            <Trash2 />
            <span className="sr-only">Eliminar evento</span>
          </Button>
        </div>
      </article>
    );
  }
  return (
    <AppShell title="Agenda compartida" eyebrow="Planes de los dos">
      <div className="mx-auto max-w-4xl xl:max-w-5xl">
        <SpecialDatesSection />
        <div className="mb-3">
          <p className="eyebrow">Planes</p>
        </div>
        <div className="mb-5 flex items-center justify-between">
          <p className="text-muted-foreground">Lo próximo, sin perdernos nada.</p>
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus />
            Nuevo evento
          </Button>
        </div>
        {upcoming.length ? (
          <div className="space-y-3">{upcoming.map(renderEvent)}</div>
        ) : (
          <EmptyState
            title={past.length ? "No hay planes próximos" : "Aún no hay eventos"}
            text={
              past.length ? "¿Qué hacemos la próxima vez?" : "Creemos nuestro primer plan juntos."
            }
          />
        )}
        {past.length ? (
          <details className="past-events mt-6">
            <summary className="cursor-pointer text-sm font-bold text-muted-foreground">
              Planes pasados ({past.length})
            </summary>
            <div className="mt-3 space-y-3 opacity-80">{past.map(renderEvent)}</div>
          </details>
        ) : null}
      </div>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) setEditing(null);
        }}
      >
        <DialogContent className="rounded-3xl">
          <form onSubmit={saveEvent}>
            <DialogHeader>
              <DialogTitle className="font-display">
                {editing ? "Editar evento" : "Nuevo evento"}
              </DialogTitle>
              <DialogDescription>Los cambios serán visibles para los dos.</DialogDescription>
            </DialogHeader>
            <div className="mt-5 grid grid-cols-1 gap-4">
              <Field
                label="Título"
                name="title"
                placeholder="Ver película juntos"
                defaultValue={editing?.title}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label="Fecha"
                  name="date"
                  type="date"
                  defaultValue={editing ? localDate(editing.starts_at) : undefined}
                  required
                />
                <Field
                  label="Hora"
                  name="time"
                  type="time"
                  defaultValue={editing ? localTime(editing.starts_at) : undefined}
                  required
                />
              </div>
              <Field
                label="Duración (minutos)"
                name="duration"
                type="number"
                min={1}
                defaultValue={editing?.duration_minutes ?? undefined}
              />
              {!editing || editing.created_by === myId ? (
                <label className="flex items-start gap-3 rounded-2xl border p-3 text-sm">
                  <input
                    type="checkbox"
                    name="for_both"
                    defaultChecked={editing?.for_both ?? false}
                    className="mt-0.5 size-4 accent-[var(--primary)]"
                  />
                  <span>
                    <strong>También es para {partner?.display_name ?? "tu pareja"}</strong>
                    <span className="block text-muted-foreground">
                      Se añade a su horario además de al tuyo.
                    </span>
                  </span>
                </label>
              ) : null}
              <div className="grid gap-1.5">
                <Label htmlFor="notes">Notas</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  defaultValue={editing?.notes}
                  placeholder="Algo que recordar"
                />
              </div>
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>
            <DialogFooter className="mt-6">
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando…" : "Guardar evento"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function Field({
  label,
  name,
  ...props
}: { label: string; name: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...props} />
    </div>
  );
}
function formatEventDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
function localDate(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function localTime(value: string) {
  const date = new Date(value);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** Enlace de llamada con prefijo de España si el número no lo lleva (9 cifras). */
function telLink(phone: string) {
  const digits = phone.replace(/\s+/g, "");
  return `tel:${/^\d{9}$/.test(digits) ? `+34${digits}` : digits}`;
}

export function ChatPage() {
  const {
    messages,
    profile,
    partner,
    user,
    sendMessage,
    sendSticker,
    markMessagesRead,
    loading,
    hasOlderMessages,
    loadOlderMessages,
  } = useCouple();
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [stickersOpen, setStickersOpen] = useState(false);
  // Evita enviar el mismo mensaje dos veces si se pulsa Enviar repetidamente.
  const sendingRef = useRef(false);
  const me = memberFromEmail(user?.email);
  const unreadCount = messages.filter(
    (message) => message.author_id !== profile?.id && !message.read_at,
  ).length;
  useEffect(() => {
    // Marcar como leído no es crítico: si falla, se reintenta la próxima vez sin molestar.
    if (!loading && unreadCount > 0) markMessagesRead().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar los no leídos
  }, [loading, unreadCount]);
  const list = useMemo(() => messages, [messages]);
  if (loading || !profile) return <LoadingPage />;
  return (
    <AppShell
      title={`Chat con ${partner?.display_name ?? "tu pareja"}`}
      eyebrow="Solo para nosotros"
    >
      <div className="mx-auto flex h-[calc(100dvh-16.5rem)] min-h-[360px] lg:h-[calc(100dvh-12rem)] max-w-3xl flex-col xl:max-w-4xl overflow-hidden rounded-3xl bg-card shadow-soft">
        <div className="flex items-center gap-3 border-b border-border p-4">
          {partner ? (
            <Character
              id={partner.character}
              mood={partner.mood}
              size="sm"
              animated={false}
              ownerId={partner.id}
            />
          ) : (
            <Heart className="size-8 text-primary" />
          )}
          <div>
            <p className="font-display font-bold">
              {partner?.display_name ?? "Esperando a tu pareja"}
            </p>
            <p className="text-xs text-muted-foreground">
              {partner
                ? `${moodLabel(partner.mood, !isFemale(user?.email))} · ${relativeTime(partner.mood_changed_at)}`
                : "Comparte el código de invitación"}
            </p>
          </div>
          {partner?.phone ? (
            <a
              href={telLink(partner.phone)}
              className="call-button ml-auto mt-0"
              aria-label={`Llamar a ${partner.display_name}`}
            >
              <Phone className="size-4" /> Llamar
            </a>
          ) : null}
        </div>
        <Conversation>
          <ConversationContent className="gap-4 p-4 sm:p-6">
            {hasOlderMessages ? (
              <Button
                variant="ghost"
                size="sm"
                className="mx-auto"
                disabled={loadingOlder}
                onClick={async () => {
                  setLoadingOlder(true);
                  try {
                    await loadOlderMessages();
                  } catch (error) {
                    notifyError(error, "No se pudieron cargar los mensajes anteriores.");
                  } finally {
                    setLoadingOlder(false);
                  }
                }}
              >
                {loadingOlder ? "Cargando…" : "Ver mensajes anteriores"}
              </Button>
            ) : null}
            {list.length ? (
              list.map((message) => {
                const mine = message.author_id === profile.id;
                const sticker = parseSticker(message.attachment_url);
                const url = sticker ? stickerUrl(sticker) : undefined;
                return (
                  <Message key={message.id} from={mine ? "user" : "assistant"}>
                    {url ? (
                      <img
                        src={url}
                        alt={`Sticker: ${moodLabel(sticker!.mood, isFeminine(sticker!.member))}`}
                        className={cn("chat-sticker", mine && "ml-auto")}
                        loading="lazy"
                      />
                    ) : (
                      <MessageContent className={mine ? "chat-user" : "chat-partner"}>
                        <MessageResponse>{message.text}</MessageResponse>
                      </MessageContent>
                    )}
                    <span className={cn("text-[10px] text-muted-foreground", mine && "ml-auto")}>
                      {new Intl.DateTimeFormat("es-ES", {
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(message.created_at))}
                      {mine ? (message.read_at ? " · Leído" : " · Enviado") : ""}
                    </span>
                  </Message>
                );
              })
            ) : (
              <EmptyState
                title="Nuestra conversación empieza aquí"
                text="Escribe el primer mensaje cuando quieras."
              />
            )}
            <ConversationScrollButton />
          </ConversationContent>
        </Conversation>
        <div className="border-t border-border p-3">
          {stickersOpen && me && user ? (
            <StickerPicker
              me={me}
              partner={partnerOf(me)}
              userId={user.id}
              onPick={(ref) => {
                pushRecent(user.id, ref);
                setStickersOpen(false);
                run(sendSticker(ref), "No se pudo enviar el sticker.");
              }}
            />
          ) : null}
          <PromptInput
            onSubmit={async ({ text }) => {
              if (!text.trim() || !partner || sendingRef.current) return;
              sendingRef.current = true;
              try {
                await sendMessage(text);
              } catch (error) {
                // El campo recupera el texto para poder reintentar.
                notifyError(error, "No se pudo enviar el mensaje.");
                throw error;
              } finally {
                sendingRef.current = false;
              }
            }}
            className="rounded-2xl bg-background"
          >
            <PromptInputTextarea
              placeholder={
                partner ? `Escribe a ${partner.display_name}…` : "Tu pareja aún no se ha unido"
              }
              className="min-h-16"
              disabled={!partner}
            />
            <PromptInputFooter className="justify-between">
              <Button
                type="button"
                variant={stickersOpen ? "secondary" : "ghost"}
                size="icon-sm"
                disabled={!partner || !me}
                onClick={() => setStickersOpen((open) => !open)}
                aria-label="Stickers"
                aria-expanded={stickersOpen}
              >
                <Smile />
              </Button>
              <PromptInputSubmit disabled={!partner} />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </AppShell>
  );
}

export function SettingsPage() {
  const { profile, user, partner, couple, signOut, loading } = useCouple();
  const availableCharacters = charactersFor(memberFromEmail(user?.email));
  const navigate = useNavigate();
  if (loading || !profile) return <LoadingPage />;
  return (
    <AppShell title="Configuración" eyebrow="Tu espacio privado">
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-5 md:grid-cols-2 xl:max-w-5xl">
        <section className="surface-card">
          <div className="flex items-center gap-4">
            <Character id={profile.character} mood={profile.mood} size="md" ownerId={profile.id} />
            <div className="min-w-0 flex-1">
              <p className="eyebrow">Mi personaje</p>
              <h2 className="section-title">
                {availableCharacters.find((item) => item.id === profile.character)?.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                {moodLabel(profile.mood, isFemale(user?.email))}
              </p>
            </div>
            <Button asChild variant="outline">
              <Link to="/personajes">Cambiar</Link>
            </Button>
          </div>
        </section>
        <section className="surface-card">
          <p className="eyebrow">Perfil</p>
          <h2 className="section-title mt-2">{profile.display_name}</h2>
          <Button asChild variant="secondary" className="mt-3 w-full">
            <Link to="/estado">Cambiar estado</Link>
          </Button>
        </section>
        <StudySettingsCard />
        <section className="surface-card">
          <p className="eyebrow">Pareja vinculada</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl bg-secondary">
              <UserRound />
            </div>
            <div>
              <h2 className="font-display font-bold">
                {partner?.display_name ?? "Esperando a tu pareja"}
              </h2>
              <p className="text-xs text-muted-foreground">
                Código {couple?.invite_code} · Conexión privada
              </p>
            </div>
            <ShieldCheck className="ml-auto text-success" />
          </div>
        </section>
        <NotificationsCard />
        <AlertSoundCard />
        <Button
          variant="outline"
          className="md:col-span-2"
          onClick={async () => {
            try {
              await signOut();
              navigate({ to: "/auth", replace: true });
            } catch (error) {
              notifyError(error, "No se pudo cerrar la sesión.");
            }
          }}
        >
          <LogOut />
          Cerrar sesión
        </Button>
      </div>
    </AppShell>
  );
}

export function WelcomePage() {
  const { createCouple, joinCouple, loading, couple } = useCouple();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (couple) void navigate({ to: "/" });
  }, [couple, navigate]);
  if (loading) return <LoadingPage />;
  if (couple) return null;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const data = new FormData(event.currentTarget);
    try {
      if (mode === "create") {
        const code = await createCouple(String(data.get("couple-name") ?? "Nuestro espacio"));
        setMessage(`Pareja creada. Comparte el código ${code}.`);
      } else await joinCouple(String(data.get("invite-code") ?? ""));
      navigate({ to: "/personajes" });
    } catch (error) {
      setMessage(friendlyError(error, "No se pudo crear la conexión."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid min-h-screen place-items-center p-4">
      <main className="w-full max-w-4xl overflow-hidden rounded-[2rem] bg-card shadow-soft md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="welcome-art">
          <img
            src={juntosImage}
            alt="Dos personajes abrazados"
            className="mx-auto h-auto w-full max-w-xs object-contain"
            width={1024}
            height={1024}
          />
          <h1 className="mt-5 font-display text-4xl font-bold">
            Más cerca,
            <br />
            incluso desde lejos.
          </h1>
          <p className="mt-3 max-w-sm text-foreground/70">
            Creamos un único espacio privado y lo compartimos desde dos casas.
          </p>
        </section>
        <section className="p-6 sm:p-10">
          <p className="eyebrow">Te damos la bienvenida a Connect Hearts</p>
          <h2 className="mt-2 font-display text-3xl font-bold">Nuestro espacio empieza aquí</h2>
          <div className="mt-6 grid grid-cols-2 rounded-2xl bg-secondary p-1">
            <Button
              variant={mode === "create" ? "default" : "ghost"}
              onClick={() => setMode("create")}
            >
              Crear pareja
            </Button>
            <Button variant={mode === "join" ? "default" : "ghost"} onClick={() => setMode("join")}>
              Unirme
            </Button>
          </div>
          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === "create" ? (
              <Field
                label="Nombre de nuestro espacio"
                name="couple-name"
                placeholder={`${MEMBERS.a.name} & ${MEMBERS.b.name}`}
                required
              />
            ) : (
              <Field
                label="Código de invitación"
                name="invite-code"
                placeholder="AB12CD34"
                minLength={8}
                maxLength={8}
                required
              />
            )}
            <Button className="h-12 w-full" disabled={busy}>
              {busy
                ? "Conectando…"
                : mode === "create"
                  ? "Crear espacio privado"
                  : "Unirme a mi pareja"}
              <ChevronRight />
            </Button>
          </form>
          {message ? (
            <div className="mt-4 rounded-2xl bg-secondary p-4 text-sm font-bold">
              {message}
              {mode === "create" && message.startsWith("Pareja creada") ? (
                <Button className="mt-3 w-full" onClick={() => navigate({ to: "/personajes" })}>
                  Elegir mi personaje
                </Button>
              ) : null}
            </div>
          ) : null}
          <p className="mt-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4" />
            Solo nosotros dos tendremos acceso.
          </p>
        </section>
      </main>
    </div>
  );
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="surface-card py-10 text-center">
      <Heart className="mx-auto size-8 text-primary" />
      <h2 className="mt-3 font-display text-lg font-bold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
