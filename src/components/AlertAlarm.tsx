import { useEffect } from "react";
import { useCouple } from "@/lib/couple-store";
import { startAlarm, stopAlarm, unlockAudio } from "@/lib/alert-sound";

/** Igual que en el servidor: pasado este tiempo deja de insistir. */
export const ALERT_ALARM_MINUTES = 5;

/**
 * Mientras haya un aviso de "Necesito que estés conmigo" sin ver, suena y vibra
 * en bucle hasta pulsar "Lo he visto" (o hasta pasar ALERT_ALARM_MINUTES).
 * Está en la raíz para que no se corte al cambiar de pantalla. No pinta nada:
 * el aviso con el botón está en AppShell.
 */
export function AlertAlarm() {
  const { user, alerts } = useCouple();
  const incoming = alerts.find((alert) => alert.recipient_id === user?.id && !alert.read_at);
  const incomingId = incoming?.id;
  const createdAt = incoming?.created_at;

  // Los navegadores solo dejan sonar audio después de que se toque la página.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    if (!incomingId || !createdAt) return;
    const remaining = new Date(createdAt).getTime() + ALERT_ALARM_MINUTES * 60e3 - Date.now();
    if (remaining <= 0) return;
    startAlarm();
    const timeout = setTimeout(stopAlarm, remaining);
    return () => {
      clearTimeout(timeout);
      stopAlarm();
    };
  }, [incomingId, createdAt]);

  return null;
}
