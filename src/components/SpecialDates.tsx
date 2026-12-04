import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCouple, type SpecialDate } from "@/lib/couple-store";
import {
  daysUntil,
  detailLine,
  elapsedSince,
  formatDayMonth,
  kindInfo,
  milestone,
  sortByNext,
  specialDateKinds,
} from "@/lib/special-dates";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { friendlyError, run } from "@/lib/errors";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

const DATE_LABEL: Record<SpecialDate["kind"], { label: string; hint: string }> = {
  anniversary: {
    label: "¿Qué día empezamos?",
    hint: "Pon la fecha real, con el año en que empezamos. Así contamos el tiempo que llevamos juntos.",
  },
  birthday: {
    label: "Fecha de nacimiento",
    hint: "Con el año de nacimiento, para saber cuántos cumple.",
  },
  other: { label: "Fecha", hint: "Se repetirá cada año en este día." },
};

/** Cuenta atrás grande: "¡Hoy!", "Mañana" o "12 días". */
function Countdown({ days }: { days: number }) {
  return (
    <span
      className={cn("special-date-count", days <= 1 && "special-date-count-word")}
      aria-label={days === 0 ? "Es hoy" : `Faltan ${days} días`}
    >
      {days === 0 ? (
        <strong>¡Hoy!</strong>
      ) : days === 1 ? (
        <strong>Mañana</strong>
      ) : (
        <>
          <strong>{days}</strong>
          <small>días</small>
        </>
      )}
    </span>
  );
}

export function SpecialDatesSection() {
  const { specialDates, addSpecialDate, updateSpecialDate, deleteSpecialDate } = useCouple();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SpecialDate | null>(null);
  const [kind, setKind] = useState<SpecialDate["kind"]>("anniversary");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function openDialog(row: SpecialDate | null) {
    setEditing(row);
    setKind(row?.kind ?? "anniversary");
    setError("");
    setOpen(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const [year, month, day] = String(data.get("date")).split("-").map(Number);
    const title = String(data.get("title")).trim();
    if (!title || !year || !month || !day) return;
    if (kind !== "other" && new Date(year, month - 1, day) > new Date()) {
      setError(
        kind === "birthday"
          ? "Pon la fecha de nacimiento, no la del próximo cumpleaños."
          : "Pon el día en que empezamos (con ese año), no el del próximo aniversario.",
      );
      return;
    }
    const input = {
      title,
      kind,
      month,
      day,
      year: kind !== "other" || data.get("countYears") ? year : null,
    };
    setSaving(true);
    setError("");
    try {
      if (editing) await updateSpecialDate(editing.id, input);
      else await addSpecialDate(input);
      setOpen(false);
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo guardar."));
    } finally {
      setSaving(false);
    }
  }

  const rows = sortByNext(specialDates);
  const defaultDate = editing
    ? `${editing.year ?? new Date().getFullYear()}-${pad(editing.month)}-${pad(editing.day)}`
    : undefined;

  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Se repiten cada año</p>
          <h2 className="section-title">Fechas especiales</h2>
        </div>
        <Button variant="outline" onClick={() => openDialog(null)}>
          <Plus />
          Añadir
        </Button>
      </div>
      {rows.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {rows.map((row) => {
            const info = kindInfo(row.kind);
            const days = daysUntil(row);
            const extra = milestone(row);
            const detail = detailLine(row);
            return (
              <article
                key={row.id}
                data-kind={row.kind}
                className={cn("special-date", days <= 7 && "special-date-soon")}
              >
                <span className="special-date-emoji" aria-hidden>
                  {info.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-2 font-display text-base font-bold break-words">
                    {row.title}
                  </h3>
                  {detail ? <p className="text-sm font-semibold">{detail}</p> : null}
                  <p className="text-xs text-muted-foreground">
                    {formatDayMonth(row)}
                    {extra ? ` · ${extra}` : ""}
                  </p>
                </div>
                <Countdown days={days} />
                <div className="flex flex-col gap-1">
                  <Button size="icon-sm" variant="ghost" onClick={() => openDialog(row)}>
                    <Pencil />
                    <span className="sr-only">Editar {row.title}</span>
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => {
                      if (window.confirm(`¿Eliminar «${row.title}» para los dos?`))
                        run(deleteSpecialDate(row.id), "No se pudo eliminar la fecha.");
                    }}
                  >
                    <Trash2 />
                    <span className="sr-only">Eliminar {row.title}</span>
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <button type="button" className="special-date-empty" onClick={() => openDialog(null)}>
          <span aria-hidden>💞</span>
          <span>
            <strong className="block">Añade nuestro aniversario y los cumpleaños</strong>
            <span className="text-sm text-muted-foreground">
              Nos avisará el día antes y el mismo día.
            </span>
          </span>
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-3xl">
          <form onSubmit={save}>
            <DialogHeader>
              <DialogTitle className="font-display">
                {editing ? "Editar fecha" : "Nueva fecha especial"}
              </DialogTitle>
              <DialogDescription>Se repite cada año y la veremos los dos.</DialogDescription>
            </DialogHeader>
            <div className="mt-5 grid gap-4">
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo">
                {specialDateKinds.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    role="radio"
                    aria-checked={kind === k.id}
                    className={cn("kind-choice", kind === k.id && "kind-choice-active")}
                    onClick={() => setKind(k.id)}
                  >
                    <span className="text-xl" aria-hidden>
                      {k.emoji}
                    </span>
                    {k.label}
                  </button>
                ))}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sd-title">Título</Label>
                <Input
                  id="sd-title"
                  name="title"
                  maxLength={80}
                  placeholder={
                    kind === "birthday"
                      ? "Cumpleaños de…"
                      : kind === "anniversary"
                        ? "Nuestro aniversario"
                        : "El día que nos conocimos"
                  }
                  defaultValue={editing?.title}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sd-date">{DATE_LABEL[kind].label}</Label>
                <Input
                  id="sd-date"
                  name="date"
                  type="date"
                  defaultValue={defaultDate}
                  max={kind === "other" ? undefined : new Date().toISOString().slice(0, 10)}
                  required
                />
                <p className="text-xs text-muted-foreground">{DATE_LABEL[kind].hint}</p>
              </div>
              {kind === "other" ? (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="countYears"
                    defaultChecked={editing ? editing.year !== null : true}
                    className="size-4 accent-[var(--primary)]"
                  />
                  Contar los años desde esa fecha
                </label>
              ) : null}
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>
            <DialogFooter className="mt-6">
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando…" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Tarjeta compacta para Inicio con la próxima fecha especial. */
export function NextSpecialDateCard() {
  const { specialDates } = useCouple();
  const next = sortByNext(specialDates)[0];
  if (!next) return null;
  const info = kindInfo(next.kind);
  const days = daysUntil(next);
  const extra = milestone(next);
  const detail = detailLine(next);
  const together = next.kind === "anniversary" ? elapsedSince(next) : null;
  return (
    <Link
      to="/agenda"
      data-kind={next.kind}
      className={cn(
        "special-date surface-card mt-5 transition-transform hover:-translate-y-0.5",
        days <= 7 && "special-date-soon",
      )}
    >
      <span className="special-date-emoji" aria-hidden>
        {info.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <p className="eyebrow">Próxima fecha especial</p>
        <h2 className="section-title truncate">{next.title}</h2>
        {detail ? <p className="text-sm font-semibold">{detail}</p> : null}
        <p className="text-sm text-muted-foreground">
          {formatDayMonth(next)}
          {extra ? ` · ${extra}` : ""}
          {together ? ` · ${together.totalDays.toLocaleString("es-ES")} días juntos` : ""}
        </p>
      </div>
      <Countdown days={days} />
      <ChevronRight className="hidden text-muted-foreground sm:block" />
    </Link>
  );
}
