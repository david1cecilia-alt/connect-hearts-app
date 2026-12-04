import { useNavigate } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNotifications } from "@/lib/notifications-store";

/** Campana de Inicio: los últimos avisos enviados, por si el móvil estaba en silencio. */
export function NotificationBell() {
  const { notifications, unread, markAllRead } = useNotifications();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) void markAllRead();
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="notif-bell"
          aria-label={unread ? `Avisos, ${unread} sin leer` : "Avisos"}
        >
          <Bell className="size-5" />
          {unread ? <span className="notif-dot">{unread > 9 ? "9+" : unread}</span> : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="notif-panel w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="border-b border-border px-4 py-3">
          <p className="font-display text-base font-bold">Últimos avisos</p>
          <p className="text-xs text-muted-foreground">
            Los 10 más recientes que te ha enviado la app.
          </p>
        </div>
        {notifications.length ? (
          <ul className="max-h-[60vh] overflow-y-auto py-1">
            {notifications.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="notif-item"
                  data-unread={item.read_at ? undefined : true}
                  onClick={() => {
                    setOpen(false);
                    void navigate({ href: item.url || "/" });
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm">{item.title}</strong>
                    {item.body ? (
                      <span className="block whitespace-pre-line text-xs text-muted-foreground">
                        {item.body}
                      </span>
                    ) : null}
                  </span>
                  <time className="shrink-0 text-[11px] text-muted-foreground">
                    {timeAgo(item.created_at)}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Aún no hay avisos. Aquí aparecerán aunque tengas el móvil en silencio.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return "ayer";
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(new Date(iso));
}
