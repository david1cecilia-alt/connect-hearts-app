import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { appSoundsEnabled, playNotificationSound, setAppSoundsEnabled } from "@/lib/app-sounds";

/** Ajustes: sonidos cortos de la app (cambio de estado, avisos con la app abierta, resumen). */
export function StudySettingsCard() {
  const [sounds, setSounds] = useState(true);
  useEffect(() => setSounds(appSoundsEnabled()), []);
  return (
    <section className="surface-card">
      <p className="eyebrow">Sonidos de la app</p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div>
          <p className="font-bold">Sonidos en este dispositivo</p>
          <p className="text-xs text-muted-foreground">
            Al cambiar de estado, al llegar un aviso con la app abierta y en el resumen. Si el móvil
            está en silencio, no suenan.
          </p>
        </div>
        <Switch
          checked={sounds}
          onCheckedChange={(value) => {
            setSounds(value);
            setAppSoundsEnabled(value);
            if (value) playNotificationSound();
          }}
          aria-label="Sonidos de la app"
        />
      </div>
    </section>
  );
}
