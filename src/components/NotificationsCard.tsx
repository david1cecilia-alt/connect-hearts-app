import { useEffect, useState } from "react";
import { Bell, BellRing, Share } from "lucide-react";
import { useCouple } from "@/lib/couple-store";
import {
  disablePush,
  enablePush,
  getPushStatus,
  sendTestNotification,
  type PushStatus,
} from "@/lib/push";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";

const HELP: Record<PushStatus, string> = {
  on: "Este dispositivo recibe mensajes, avisos, cambios de estado y recordatorios.",
  off: "Actívalas para enterarte aunque tengas la app cerrada.",
  denied:
    "Las bloqueaste en el navegador. Actívalas en los ajustes del sitio (icono junto a la dirección) y vuelve aquí.",
  unsupported: "Este navegador no admite notificaciones. Prueba con Chrome, Edge o Safari.",
  "ios-install":
    "En iPhone solo funcionan con la app instalada: en Safari pulsa Compartir y luego «Añadir a pantalla de inicio». Ábrela desde el icono y vuelve aquí.",
};

export function NotificationsCard() {
  const { profile, setNotifications } = useCouple();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void getPushStatus().then(setStatus);
  }, []);

  const enabled = status === "on" && Boolean(profile?.notifications_enabled);

  async function toggle(value: boolean) {
    setBusy(true);
    setMessage("");
    try {
      if (value) {
        const next = await enablePush();
        setStatus(next);
        if (next === "on") await setNotifications(true);
      } else {
        await disablePush();
        setStatus(await getPushStatus());
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "";
      const isBrave = Boolean((navigator as Navigator & { brave?: unknown }).brave);
      setMessage(
        /push service/i.test(text) && isBrave
          ? "Brave bloquea las notificaciones por defecto. Ve a brave://settings/privacy, activa «Usar servicios de Google para mensajería push», reinicia Brave y vuelve a intentarlo."
          : /push service/i.test(text)
            ? "El navegador no pudo conectar con su servicio de notificaciones. Prueba con Chrome o Edge."
            : text || "No se pudieron activar.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMessage("");
    try {
      const sent = await sendTestNotification();
      setMessage(
        sent
          ? "Enviada. Debería llegarte en unos segundos."
          : "No se encontró ningún dispositivo activo. Desactiva y vuelve a activar.",
      );
    } catch {
      setMessage("No se pudo enviar la prueba.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-card">
      <p className="eyebrow">Notificaciones</p>
      <div className="mt-3 flex items-center gap-3">
        {enabled ? (
          <BellRing className="size-5 text-primary" />
        ) : (
          <Bell className="size-5 text-muted-foreground" />
        )}
        <div className="flex-1">
          <p className="font-bold">En este dispositivo</p>
          <p className="text-xs text-muted-foreground">Mensajes, avisos, estados y fechas</p>
        </div>
        <Switch
          checked={enabled}
          disabled={busy || status === null || status === "unsupported" || status === "ios-install"}
          onCheckedChange={(value) => void toggle(value)}
          aria-label="Notificaciones en este dispositivo"
        />
      </div>
      {status ? (
        <p className="mt-3 flex gap-2 rounded-xl bg-secondary p-3 text-xs text-secondary-foreground">
          {status === "ios-install" ? <Share className="size-4 shrink-0" /> : null}
          {HELP[enabled ? "on" : status === "on" ? "off" : status]}
        </p>
      ) : null}
      {enabled ? (
        <Button variant="outline" size="sm" className="mt-3 w-full" disabled={busy} onClick={test}>
          Enviarme una notificación de prueba
        </Button>
      ) : null}
      {message ? <p className="mt-2 text-xs text-muted-foreground">{message}</p> : null}
    </section>
  );
}
