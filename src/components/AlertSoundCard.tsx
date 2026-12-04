import { useEffect, useState } from "react";
import { Check, ChevronDown, Play, Volume2 } from "lucide-react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import {
  alertSounds,
  canVibrate,
  getAlertSound,
  previewAlertSound,
  setAlertSound,
  type AlertSoundId,
} from "@/lib/alert-sound";

/** Ajustes: qué suena en este dispositivo cuando llega un "Necesito que estés conmigo". */
export function AlertSoundCard() {
  const [selected, setSelected] = useState<AlertSoundId | null>(null);
  const [vibrates, setVibrates] = useState(true);
  const [open, setOpen] = useState(false);

  // localStorage y navigator solo existen en el navegador (no durante el SSR).
  useEffect(() => {
    setSelected(getAlertSound());
    setVibrates(canVibrate());
  }, []);

  function choose(id: AlertSoundId) {
    setSelected(id);
    setAlertSound(id);
    void previewAlertSound(id);
  }

  return (
    <section className="surface-card">
      <p className="eyebrow">Aviso «Necesito que estés conmigo»</p>
      <button
        type="button"
        className="mt-3 flex w-full items-center gap-3 text-left"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Volume2 className="size-5 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Sonido en este dispositivo</p>
          <p className="text-xs text-muted-foreground">
            {alertSounds.find((sound) => sound.id === selected)?.label ?? "…"} · suena en bucle
            hasta pulsar «Lo he visto»
          </p>
        </div>
        <ChevronDown
          className={cn("size-5 shrink-0 text-primary transition-transform", open && "rotate-180")}
        />
      </button>
      {open ? (
        <>
          <div role="radiogroup" aria-label="Sonido del aviso" className="mt-3 grid gap-2">
            {alertSounds.map((sound) => {
              const active = selected === sound.id;
              return (
                <div
                  key={sound.id}
                  className={cn(
                    "flex items-center gap-2 rounded-2xl border p-1 pl-3 transition-colors",
                    active ? "border-primary bg-secondary" : "border-border",
                  )}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className="flex min-w-0 flex-1 items-center gap-3 py-1.5 text-left"
                    onClick={() => choose(sound.id)}
                  >
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border-2",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border",
                      )}
                    >
                      {active ? <Check className="size-3" strokeWidth={3} /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{sound.label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {sound.description}
                      </span>
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void previewAlertSound(sound.id)}
                    aria-label={`Probar ${sound.label}`}
                  >
                    <Play />
                  </Button>
                </div>
              );
            })}
          </div>
          <p className="mt-3 rounded-xl bg-secondary p-3 text-xs text-secondary-foreground">
            {vibrates
              ? "Con la app abierta suena y vibra sin parar. Con la app cerrada, la notificación se repite cada 30 segundos."
              : "Con la app abierta suena sin parar (este navegador no permite vibrar). Con la app cerrada, la notificación se repite cada 30 segundos con el sonido del sistema."}{" "}
            Si el móvil está en silencio, no sonará.
          </p>
        </>
      ) : null}
    </section>
  );
}
