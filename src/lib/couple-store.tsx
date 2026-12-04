import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { CharacterId, MoodId } from "./couple-data";
import { stickerKey, stickerText, type StickerRef } from "./stickers";
import { disablePush, syncPushSubscription, unsubscribeWithoutSession } from "./push";
import { friendlyError } from "./errors";
import { playMoodSound } from "./app-sounds";

type Profile = Tables<"profiles">;
type SharedEvent = Tables<"events">;
type SharedMessage = Tables<"messages">;
type SharedAlert = Tables<"alerts">;
type Couple = Tables<"couples">;
export type SpecialDate = Tables<"special_dates">;
export type SpecialDateInput = Pick<SpecialDate, "title" | "kind" | "month" | "day" | "year">;

type CoupleStore = {
  loading: boolean;
  user: User | null;
  profile: Profile | null;
  partner: Profile | null;
  couple: Couple | null;
  messages: SharedMessage[];
  events: SharedEvent[];
  alerts: SharedAlert[];
  specialDates: SpecialDate[];
  unreadMessages: number;
  /** Hay mensajes más antiguos que los cargados. */
  hasOlderMessages: boolean;
  loadOlderMessages: () => Promise<void>;
  error: string | null;
  refresh: () => Promise<void>;
  setMood: (mood: MoodId) => Promise<void>;
  updateStudySettings: (values: {
    weekly_goal_hours?: number | null;
    phone?: string | null;
  }) => Promise<void>;
  setCharacter: (character: CharacterId) => Promise<void>;
  setName: (name: string) => Promise<void>;
  setNotifications: (value: boolean) => Promise<void>;
  createCouple: (name: string) => Promise<string>;
  joinCouple: (code: string) => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  sendSticker: (ref: StickerRef) => Promise<void>;
  markMessagesRead: () => Promise<void>;
  addEvent: (input: EventInput) => Promise<void>;
  updateEvent: (id: string, input: EventInput) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  sendCompanionAlert: () => Promise<void>;
  markAlertsRead: () => Promise<void>;
  addSpecialDate: (input: SpecialDateInput) => Promise<void>;
  updateSpecialDate: (id: string, input: SpecialDateInput) => Promise<void>;
  deleteSpecialDate: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export type EventInput = {
  title: string;
  startsAt: string;
  durationMinutes: number | null;
  notes: string;
  /** También va al horario de la pareja. Solo lo cambia quien creó el evento. */
  forBoth?: boolean | undefined;
};

const StoreContext = createContext<CoupleStore | null>(null);

/** Mensajes que se cargan de golpe; "Ver anteriores" carga otro bloque igual. */
const MESSAGE_PAGE = 100;

function messageFor(error: unknown) {
  return friendlyError(error, "No se pudieron cargar los datos.");
}

export function CoupleProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [couple, setCouple] = useState<Couple | null>(null);
  const [messages, setMessages] = useState<SharedMessage[]>([]);
  const [events, setEvents] = useState<SharedEvent[]>([]);
  const [alerts, setAlerts] = useState<SharedAlert[]>([]);
  const [specialDates, setSpecialDates] = useState<SpecialDate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const messageLimit = useRef(MESSAGE_PAGE);

  const loadedFor = useRef<string | null>(null);
  const fetchData = useCallback(async (activeUser: User | null) => {
    if (!activeUser) {
      setProfile(null);
      setPartner(null);
      setCouple(null);
      setMessages([]);
      setEvents([]);
      setAlerts([]);
      setSpecialDates([]);
      setHasOlderMessages(false);
      messageLimit.current = MESSAGE_PAGE;
      loadedFor.current = null;
      setLoading(false);
      return;
    }
    // Solo se muestra la pantalla de carga la primera vez (o al cambiar de cuenta);
    // las recargas por tiempo real se hacen en segundo plano, sin parpadeo.
    if (loadedFor.current !== activeUser.id) {
      setLoading(true);
      messageLimit.current = MESSAGE_PAGE;
    }
    setError(null);
    try {
      const displayName = String(
        activeUser.user_metadata?.["full_name"] ||
          activeUser.user_metadata?.["name"] ||
          activeUser.email?.split("@")[0] ||
          "Mi amor",
      ).slice(0, 40);
      const { error: profileError } = await supabase
        .from("profiles")
        .upsert(
          { id: activeUser.id, display_name: displayName },
          { onConflict: "id", ignoreDuplicates: true },
        );
      if (profileError) throw profileError;

      const { data: myProfile, error: myProfileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", activeUser.id)
        .single();
      if (myProfileError) throw myProfileError;
      setProfile(myProfile);

      const { data: membership, error: membershipError } = await supabase
        .from("couple_members")
        .select("couple_id")
        .eq("user_id", activeUser.id)
        .maybeSingle();
      if (membershipError) throw membershipError;
      if (!membership) {
        setCouple(null);
        setPartner(null);
        setMessages([]);
        setEvents([]);
        setAlerts([]);
        setSpecialDates([]);
        return;
      }

      const [coupleResult, membersResult, messagesResult, eventsResult, alertsResult, datesResult] =
        await Promise.all([
          supabase.from("couples").select("*").eq("id", membership.couple_id).single(),
          supabase.from("couple_members").select("user_id").eq("couple_id", membership.couple_id),
          // Solo los últimos mensajes (los más nuevos primero; se invierten abajo).
          supabase
            .from("messages")
            .select("*")
            .eq("couple_id", membership.couple_id)
            .order("created_at", { ascending: false })
            .limit(messageLimit.current),
          supabase
            .from("events")
            .select("*")
            .eq("couple_id", membership.couple_id)
            .order("starts_at"),
          supabase
            .from("alerts")
            .select("*")
            .eq("couple_id", membership.couple_id)
            .order("created_at", { ascending: false }),
          supabase
            .from("special_dates")
            .select("*")
            .eq("couple_id", membership.couple_id)
            .order("month")
            .order("day"),
        ]);
      if (coupleResult.error) throw coupleResult.error;
      if (membersResult.error) throw membersResult.error;
      if (messagesResult.error) throw messagesResult.error;
      if (eventsResult.error) throw eventsResult.error;
      if (alertsResult.error) throw alertsResult.error;
      if (datesResult.error) throw datesResult.error;

      setCouple(coupleResult.data);
      const latest = messagesResult.data ?? [];
      setMessages([...latest].reverse());
      setHasOlderMessages(latest.length >= messageLimit.current);
      setEvents(eventsResult.data ?? []);
      setAlerts(alertsResult.data ?? []);
      setSpecialDates(datesResult.data ?? []);
      const partnerId = membersResult.data?.find(
        (member) => member.user_id !== activeUser.id,
      )?.user_id;
      if (partnerId) {
        const { data: partnerProfile, error: partnerError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", partnerId)
          .single();
        if (partnerError) throw partnerError;
        setPartner(partnerProfile);
      } else {
        setPartner(null);
      }
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      loadedFor.current = activeUser.id;
      setLoading(false);
    }
  }, []);

  // Las recargas van de una en una. Si llegan varias mientras hay una en marcha
  // (acción propia + aviso en tiempo real + volver a la app), se juntan en una sola
  // al terminar. Así no se pisan con datos viejos ni se repiten consultas.
  const running = useRef<Promise<void> | null>(null);
  const pending = useRef<{ user: User | null; promise: Promise<void> } | null>(null);
  const loadData = useCallback(
    function load(activeUser: User | null): Promise<void> {
      if (!running.current) {
        running.current = fetchData(activeUser).finally(() => {
          running.current = null;
        });
        return running.current;
      }
      if (pending.current) {
        pending.current.user = activeUser;
        return pending.current.promise;
      }
      const entry = { user: activeUser, promise: Promise.resolve() };
      entry.promise = running.current.then(() => {
        pending.current = null;
        return load(entry.user);
      });
      pending.current = entry;
      return entry.promise;
    },
    [fetchData],
  );

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setUser(data.user ?? null);
      void loadData(data.user ?? null);
      // El dispositivo solo recibe avisos de la cuenta que tiene la sesión abierta.
      if (data.user) void syncPushSubscription();
      else
        // getSession es local: no confundir "sin conexión" con "sin sesión".
        void supabase.auth.getSession().then(({ data: { session } }) => {
          if (!session) void unsubscribeWithoutSession().catch(() => undefined);
        });
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (event === "SIGNED_IN" && nextUser) void syncPushSubscription();
      void loadData(nextUser);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadData]);

  useEffect(() => {
    if (!couple?.id) return;
    const channel = supabase
      .channel(`couple-${couple.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => void loadData(user),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "couple_members",
          filter: `couple_id=eq.${couple.id}`,
        },
        () => void loadData(user),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `couple_id=eq.${couple.id}` },
        () => void loadData(user),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "events", filter: `couple_id=eq.${couple.id}` },
        () => void loadData(user),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "alerts", filter: `couple_id=eq.${couple.id}` },
        () => void loadData(user),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "special_dates",
          filter: `couple_id=eq.${couple.id}`,
        },
        () => void loadData(user),
      )
      // Supabase no permite filtrar los borrados: se escuchan sin filtro y se recarga
      // (RLS sigue limitando qué datos se leen después).
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "events" },
        () => void loadData(user),
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "special_dates" },
        () => void loadData(user),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [couple?.id, loadData, user]);

  // Red de seguridad: al volver a la app (cambio de pestaña, desbloquear el móvil,
  // recuperar conexión) se recargan los datos por si se perdió algún aviso en tiempo real.
  useEffect(() => {
    if (!user) return;
    let last = 0;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - last < 3000) return;
      last = now;
      void loadData(user);
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [loadData, user]);

  const updateProfile = useCallback(
    async (values: Partial<Profile>) => {
      if (!user) return;
      const previous = profile;
      setProfile((current) => (current ? { ...current, ...values } : current));
      const { error: updateError } = await supabase
        .from("profiles")
        .update(values)
        .eq("id", user.id);
      if (updateError) {
        // Error de una acción: se revierte y se avisa donde se lanzó (no es un fallo de carga).
        setProfile(previous);
        throw updateError;
      }
      await loadData(user);
    },
    [loadData, profile, user],
  );

  const value = useMemo<CoupleStore>(
    () => ({
      loading,
      user,
      profile,
      partner,
      couple,
      messages,
      events,
      alerts,
      specialDates,
      error,
      unreadMessages: messages.filter(
        (message) => message.author_id !== user?.id && !message.read_at,
      ).length,
      refresh: async () => loadData(user),
      hasOlderMessages,
      loadOlderMessages: async () => {
        messageLimit.current += MESSAGE_PAGE;
        await loadData(user);
      },
      setMood: async (mood) => {
        await updateProfile({ mood });
        playMoodSound();
      },
      setCharacter: async (character) => updateProfile({ character }),
      updateStudySettings: async (values) => updateProfile(values),
      setName: async (display_name) =>
        updateProfile({ display_name: display_name.trim().slice(0, 40) }),
      setNotifications: async (notifications_enabled) => updateProfile({ notifications_enabled }),
      createCouple: async (name) => {
        const { data, error: rpcError } = await supabase.rpc("create_couple", { _name: name });
        if (rpcError) throw rpcError;
        await loadData(user);
        return data?.[0]?.invite_code ?? "";
      },
      joinCouple: async (code) => {
        const { data, error: rpcError } = await supabase.rpc("join_couple", {
          _invite_code: code,
        });
        if (rpcError) throw rpcError;
        if (!data) throw new Error("Código no válido, caducado o bloqueado temporalmente.");
        await loadData(user);
      },
      sendMessage: async (text) => {
        if (!user || !couple) return;
        const { error: sendError } = await supabase
          .from("messages")
          .insert({ couple_id: couple.id, author_id: user.id, text: text.trim() });
        if (sendError) throw sendError;
        await loadData(user);
      },
      sendSticker: async (ref) => {
        if (!user || !couple) return;
        const { error: sendError } = await supabase.from("messages").insert({
          couple_id: couple.id,
          author_id: user.id,
          text: stickerText(ref),
          attachment_url: stickerKey(ref),
        });
        if (sendError) throw sendError;
        await loadData(user);
      },
      markMessagesRead: async () => {
        if (!user || !couple) return;
        const { error: readError } = await supabase
          .from("messages")
          .update({ read_at: new Date().toISOString() })
          .eq("couple_id", couple.id)
          .neq("author_id", user.id)
          .is("read_at", null);
        if (readError) throw readError;
        await loadData(user);
      },
      addEvent: async (input) => {
        if (!user || !couple) return;
        const { error: insertError } = await supabase.from("events").insert({
          couple_id: couple.id,
          created_by: user.id,
          title: input.title,
          starts_at: input.startsAt,
          duration_minutes: input.durationMinutes,
          notes: input.notes,
          for_both: input.forBoth ?? false,
        });
        if (insertError) throw insertError;
        await loadData(user);
      },
      updateEvent: async (id, input) => {
        const { error: updateError } = await supabase
          .from("events")
          .update({
            title: input.title,
            starts_at: input.startsAt,
            duration_minutes: input.durationMinutes,
            notes: input.notes,
            ...(input.forBoth === undefined ? {} : { for_both: input.forBoth }),
          })
          .eq("id", id);
        if (updateError) throw updateError;
        await loadData(user);
      },
      deleteEvent: async (id) => {
        const { error: deleteError } = await supabase.from("events").delete().eq("id", id);
        if (deleteError) throw deleteError;
        await loadData(user);
      },
      sendCompanionAlert: async () => {
        if (!user || !couple || !partner) throw new Error("Tu pareja aún no se ha unido.");
        const { error: alertError } = await supabase
          .from("alerts")
          .insert({ couple_id: couple.id, sender_id: user.id, recipient_id: partner.id });
        if (alertError) throw alertError;
        await loadData(user);
      },
      markAlertsRead: async () => {
        if (!user) return;
        const { error: readError } = await supabase
          .from("alerts")
          .update({ read_at: new Date().toISOString() })
          .eq("recipient_id", user.id)
          .is("read_at", null);
        if (readError) throw readError;
        await loadData(user);
      },
      addSpecialDate: async (input) => {
        if (!user || !couple) return;
        const { error: insertError } = await supabase
          .from("special_dates")
          .insert({ ...input, couple_id: couple.id, created_by: user.id });
        if (insertError) throw insertError;
        await loadData(user);
      },
      updateSpecialDate: async (id, input) => {
        const { error: updateError } = await supabase
          .from("special_dates")
          .update(input)
          .eq("id", id);
        if (updateError) throw updateError;
        await loadData(user);
      },
      deleteSpecialDate: async (id) => {
        const { error: deleteError } = await supabase.from("special_dates").delete().eq("id", id);
        if (deleteError) throw deleteError;
        await loadData(user);
      },
      signOut: async () => {
        // Este dispositivo deja de recibir avisos de esta cuenta.
        await disablePush().catch(() => undefined);
        // Solo cierra la sesión de este dispositivo; los demás siguen abiertos.
        await supabase.auth.signOut({ scope: "local" });
      },
    }),
    [
      alerts,
      couple,
      error,
      events,
      hasOlderMessages,
      loadData,
      loading,
      messages,
      partner,
      profile,
      specialDates,
      updateProfile,
      user,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useCouple() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useCouple must be used inside CoupleProvider");
  return store;
}
