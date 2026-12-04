import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCouple } from "./couple-store";
import {
  addDays,
  setSubjectNames,
  startOfDay,
  type ScheduleInput,
  type ScheduleItem,
  type Subject,
  type SubjectGrade,
} from "./schedule";

/**
 * Horario personal ("Mi horario"). Va aparte de useCouple porque sus datos son privados:
 * RLS solo deja leer y cambiar los eventos propios.
 */
type ScheduleStore = {
  items: ScheduleItem[];
  loading: boolean;
  addItem: (input: ScheduleInput) => Promise<void>;
  updateItem: (id: string, input: ScheduleInput) => Promise<void>;
  moveItem: (id: string, startsAt: Date, endsAt: Date) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  /** Bloque Personal que viene de un evento de la agenda. */
  linkEvent: (eventId: string, title: string, startsAt: Date, endsAt: Date) => Promise<void>;
  updateLinked: (id: string, title: string, startsAt: Date, endsAt: Date) => Promise<void>;
  /** Pedido desde el aviso de choque: abrir "Mi horario" en modo Mover con este bloque. */
  moveRequest: MoveRequest | null;
  setMoveRequest: (request: MoveRequest | null) => void;
  subjects: Subject[];
  saveSubject: (input: {
    id?: string;
    name: string;
    emoji: string | null;
    color: string | null;
    period_type: string;
  }) => Promise<Subject>;
  grades: SubjectGrade[];
  saveGrade: (input: {
    id?: string;
    subject_id: string;
    name: string;
    term: string;
    weight: number | null;
    grade: number;
    graded_on: string;
  }) => Promise<void>;
  deleteGrade: (id: string) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  setGrades: (
    id: string,
    grades: {
      expected_grade?: number | null;
      actual_grade?: number | null;
      weight?: number | null;
    },
  ) => Promise<void>;
};

/**
 * Mover un bloque que choca con un evento. El evento aún no está en el horario (no cabe), así
 * que se pasa su franja para que cuente como ocupada mientras se elige el hueco.
 */
export type MoveRequest = {
  itemId: string;
  blocker: { eventId: string; title: string; start: Date; end: Date };
};

// Exportado para las rutas de prueba con datos falsos.
export const ScheduleContext = createContext<ScheduleStore | null>(null);

/** Se cargan los eventos desde hace ~2 meses: lo anterior no se muestra en ningún sitio útil. */
const HISTORY_DAYS = 62;

function toRow(input: ScheduleInput) {
  const exam = input.kind === "exam";
  return {
    kind: input.kind,
    title: input.title.trim() || null,
    starts_at: input.startsAt.toISOString(),
    ends_at: input.endsAt.toISOString(),
    notes: input.notes.trim() || null,
    subject_id: exam ? (input.subjectId ?? null) : null,
    term: exam ? (input.term ?? null) : null,
    weight: exam ? (input.weight ?? null) : null,
  };
}

export function ScheduleProvider({ children }: { children: ReactNode }) {
  const { user } = useCouple();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [grades, setGradeRows] = useState<SubjectGrade[]>([]);
  const [moveRequest, setMoveRequest] = useState<MoveRequest | null>(null);

  const loadSubjects = useCallback(async () => {
    if (!userId) {
      setSubjects([]);
      setSubjectNames([]);
      return;
    }
    const { data, error } = await supabase
      .from("subjects")
      .select("*")
      .eq("owner_id", userId)
      .order("name");
    if (!error && data) {
      setSubjectNames(data);
      setSubjects(data);
    }
    const { data: gradeRows, error: gradeError } = await supabase
      .from("subject_grades")
      .select("*")
      .eq("owner_id", userId)
      .order("graded_on");
    if (!gradeError && gradeRows) setGradeRows(gradeRows);
  }, [userId]);

  const load = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }
    const since = addDays(startOfDay(new Date()), -HISTORY_DAYS).toISOString();
    const { data, error } = await supabase
      .from("schedule_items")
      .select("*")
      .eq("owner_id", userId)
      .gte("ends_at", since)
      .order("starts_at");
    // Si falla en segundo plano se mantiene lo último cargado.
    if (!error && data) setItems(data);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void load();
    void loadSubjects();
  }, [load, loadSubjects]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`schedule-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "schedule_items", filter: `owner_id=eq.${userId}` },
        () => void load(),
      )
      // Los borrados no se pueden filtrar: se escuchan todos y se recarga (RLS limita lo que se lee).
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "schedule_items" },
        () => void load(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "subjects" },
        () => void loadSubjects(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "subject_grades" },
        () => void loadSubjects(),
      )
      .subscribe();
    const refresh = () => {
      if (document.visibilityState === "visible") {
        void load();
        void loadSubjects();
      }
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      void supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [userId, load, loadSubjects]);

  const value = useMemo<ScheduleStore>(
    () => ({
      items,
      loading,
      addItem: async (input) => {
        const { error } = await supabase.from("schedule_items").insert(toRow(input));
        if (error) throw error;
        await load();
      },
      updateItem: async (id, input) => {
        const { error } = await supabase.from("schedule_items").update(toRow(input)).eq("id", id);
        if (error) throw error;
        await load();
      },
      moveItem: async (id, startsAt, endsAt) => {
        const { error } = await supabase
          .from("schedule_items")
          .update({ starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString() })
          .eq("id", id);
        if (error) throw error;
        await load();
      },
      deleteItem: async (id) => {
        const { error } = await supabase.from("schedule_items").delete().eq("id", id);
        if (error) throw error;
        setItems((current) => current.filter((item) => item.id !== id));
      },
      linkEvent: async (eventId, title, startsAt, endsAt) => {
        const { error } = await supabase.from("schedule_items").insert({
          kind: "personal",
          title,
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          event_id: eventId,
        });
        if (error) throw error;
        await load();
      },
      updateLinked: async (id, title, startsAt, endsAt) => {
        const { error } = await supabase
          .from("schedule_items")
          .update({ title, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString() })
          .eq("id", id);
        if (error) throw error;
        await load();
      },
      moveRequest,
      setMoveRequest,
      subjects,
      saveSubject: async ({ id, name, emoji, color, period_type }) => {
        const row = { name: name.trim(), emoji: emoji || null, color: color || null, period_type };
        const query = id
          ? supabase.from("subjects").update(row).eq("id", id).select().single()
          : supabase.from("subjects").insert(row).select().single();
        const { data, error } = await query;
        if (error) throw error;
        await loadSubjects();
        return data;
      },
      deleteSubject: async (id) => {
        const { error } = await supabase.from("subjects").delete().eq("id", id);
        if (error) throw error;
        await Promise.all([loadSubjects(), load()]);
      },
      grades,
      saveGrade: async ({ id, subject_id, ...fields }) => {
        // Al editar no se envía la asignatura: una nota no cambia de asignatura (y la base de datos
        // no deja actualizar esa columna).
        const { error } = id
          ? await supabase.from("subject_grades").update(fields).eq("id", id)
          : await supabase.from("subject_grades").insert({ subject_id, ...fields });
        if (error) throw error;
        await loadSubjects();
      },
      deleteGrade: async (id) => {
        const { error } = await supabase.from("subject_grades").delete().eq("id", id);
        if (error) throw error;
        setGradeRows((current) => current.filter((grade) => grade.id !== id));
      },
      setGrades: async (id, grades) => {
        const { error } = await supabase.from("schedule_items").update(grades).eq("id", id);
        if (error) throw error;
        setItems((current) =>
          current.map((item) => (item.id === id ? { ...item, ...grades } : item)),
        );
      },
    }),
    [items, loading, load, subjects, grades, loadSubjects, moveRequest],
  );

  return <ScheduleContext.Provider value={value}>{children}</ScheduleContext.Provider>;
}

export function useSchedule() {
  const store = useContext(ScheduleContext);
  if (!store) throw new Error("useSchedule must be used inside ScheduleProvider");
  return store;
}
