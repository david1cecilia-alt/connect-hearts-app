import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useCouple } from "./couple-store";
import { playNotificationSound } from "./app-sounds";

/**
 * Bandeja de avisos: los últimos que ha enviado el servidor (los guarda la Edge Function `push`
 * en notification_log), para repasarlos aunque el móvil estuviera en silencio.
 */
export type AppNotification = Tables<"notification_log">;

type NotificationsStore = {
  notifications: AppNotification[];
  unread: number;
  markAllRead: () => Promise<void>;
};

// Exportado para las rutas de prueba con datos falsos.
export const NotificationsContext = createContext<NotificationsStore | null>(null);

const LIMIT = 10;

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useCouple();
  const userId = user?.id ?? null;
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const load = useCallback(async () => {
    if (!userId) {
      setNotifications([]);
      return;
    }
    const { data, error } = await supabase
      .from("notification_log")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(LIMIT);
    if (!error && data) setNotifications(data);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notification_log",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as AppNotification;
          setNotifications((current) =>
            [row, ...current.filter((item) => item.id !== row.id)].slice(0, LIMIT),
          );
          // Con la app abierta y a la vista: sonido y aviso dentro de la app.
          if (document.visibilityState === "visible") {
            playNotificationSound();
            toast(row.title, { description: row.body || undefined });
          }
        },
      )
      .subscribe();
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      void supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId, load]);

  const value = useMemo<NotificationsStore>(
    () => ({
      notifications,
      unread: notifications.filter((item) => !item.read_at).length,
      markAllRead: async () => {
        const ids = notifications.filter((item) => !item.read_at).map((item) => item.id);
        if (!ids.length) return;
        const now = new Date().toISOString();
        setNotifications((current) =>
          current.map((item) => (ids.includes(item.id) ? { ...item, read_at: now } : item)),
        );
        await supabase.from("notification_log").update({ read_at: now }).in("id", ids);
      },
    }),
    [notifications],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const store = useContext(NotificationsContext);
  if (!store) throw new Error("useNotifications must be used inside NotificationsProvider");
  return store;
}
