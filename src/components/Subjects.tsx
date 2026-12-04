import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Calculator, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useCouple } from "@/lib/couple-store";
import { friendlyError } from "@/lib/errors";
import {
  academicYear,
  examName,
  PERIOD_TYPES,
  termFor,
  termLabel,
  termOptions,
  weightedAverage,
  type PeriodType,
  type ScheduleItem,
  type Subject,
  type SubjectGrade,
  type Term,
} from "@/lib/schedule";
import { useSchedule } from "@/lib/schedule-store";

const EMOJIS = ["🫀", "🧠", "🦴", "💊", "🧬", "🔬", "🩺", "🦠", "🫁", "👁️", "🧪", "📖", "💻", "📐"];

/** Exámenes de todos los cursos (el store solo carga los últimos 2 meses). */
function useAllExams() {
  const { user } = useCouple();
  const { items } = useSchedule();
  const [exams, setExams] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("schedule_items")
      .select("*")
      .eq("owner_id", user.id)
      .eq("kind", "exam")
      .order("starts_at");
    if (!error && data) setExams(data);
    setLoading(false);
  }, [user]);
  // Se recarga cuando cambia algo del horario (nuevas notas, exámenes editados…).
  useEffect(() => {
    void load();
  }, [load, items]);
  return { exams, loading, setExams };
}

/** Un examen del horario o una nota añadida a mano, para agruparlos y hacer medias juntos. */
type Entry = {
  id: string;
  name: string;
  date: Date;
  term: Term;
  weight: number | null;
  grade: number | null;
  exam?: ScheduleItem;
  manual?: SubjectGrade;
};

type Group = { key: string; label: string; entries: Entry[] };

function entriesFor(exams: ScheduleItem[], grades: SubjectGrade[]): Entry[] {
  return [
    ...exams.map((exam) => ({
      id: exam.id,
      name: exam.title || "Examen",
      date: new Date(exam.starts_at),
      term: ((exam.term as Term | null) ?? termFor(new Date(exam.starts_at))) as Term,
      weight: exam.weight === null ? null : Number(exam.weight),
      grade: exam.actual_grade === null ? null : Number(exam.actual_grade),
      exam,
    })),
    ...grades.map((manual) => ({
      id: manual.id,
      name: manual.name,
      date: new Date(`${manual.graded_on}T12:00:00`),
      term: manual.term as Term,
      weight: manual.weight === null ? null : Number(manual.weight),
      grade: Number(manual.grade),
      manual,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());
}

const TERM_ORDER: Record<string, number> = { "1": 1, "2": 2, "3": 3, anual: 4 };

function groupEntries(entries: Entry[], type: string): Group[] {
  const groups = new Map<string, Group>();
  for (const original of entries) {
    // En una asignatura anual todo cuenta para el año, aunque se guardara con otro periodo.
    const entry = type === "anual" ? { ...original, term: "anual" as Term } : original;
    const year = academicYear(entry.date);
    const key = `${year}-${entry.term}`;
    if (!groups.has(key)) {
      groups.set(key, { key, label: `${termLabel(entry.term, type)} · ${year}`, entries: [] });
    }
    groups.get(key)!.entries.push(entry);
  }
  return [...groups.values()].sort((a, b) => {
    const [ya, ta] = [a.key.slice(0, 7), a.key.slice(8)];
    const [yb, tb] = [b.key.slice(0, 7), b.key.slice(8)];
    return yb.localeCompare(ya) || (TERM_ORDER[tb] ?? 0) - (TERM_ORDER[ta] ?? 0);
  });
}

function formatGrade(value: number | null) {
  return value === null ? "—" : value.toLocaleString("es-ES", { maximumFractionDigits: 2 });
}

function shortDate(date: Date) {
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(date);
}

function parseGrade(raw: string) {
  const text = raw.replace(",", ".").trim();
  if (!text) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : Number.NaN;
}

export function SubjectsPage() {
  const { subjects, grades } = useSchedule();
  const { exams, loading, setExams } = useAllExams();
  const search = useSearch({ strict: false }) as { examen?: string };
  const [editing, setEditing] = useState<Subject | "new" | null>(null);
  const [averageFor, setAverageFor] = useState<Subject | null>(null);
  const [gradeDraft, setGradeDraft] = useState<{ subject: Subject; grade?: SubjectGrade } | null>(
    null,
  );

  useEffect(() => {
    if (!search.examen || loading) return;
    const target = document.getElementById(`exam-${search.examen}`);
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [search.examen, loading]);

  const entriesBySubject = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const subject of subjects) {
      map.set(
        subject.id,
        entriesFor(
          exams.filter((exam) => exam.subject_id === subject.id),
          grades.filter((grade) => grade.subject_id === subject.id),
        ),
      );
    }
    return map;
  }, [subjects, exams, grades]);
  const withoutSubject = exams.filter((exam) => !exam.subject_id);

  return (
    <AppShell title="Asignaturas" eyebrow="Solo lo ves tú">
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link to="/horario" className="schedule-shortcut">
            <ArrowLeft className="size-4" /> Mi horario
          </Link>
          <Button onClick={() => setEditing("new")} className="rounded-full">
            <Plus /> Nueva asignatura
          </Button>
        </div>

        {!subjects.length && !loading ? (
          <section className="surface-card text-center">
            <p className="text-4xl" aria-hidden>
              🎓
            </p>
            <h2 className="mt-2 font-display text-xl font-bold">Registra tus asignaturas</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Cada una se registra una sola vez, diciendo si va por cuatrimestres, por trimestres o
              es anual. Luego, al crear un examen, eliges su asignatura y a qué periodo cuenta.
            </p>
          </section>
        ) : null}

        <div className="grid gap-4">
          {subjects.map((subject) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              entries={entriesBySubject.get(subject.id) ?? []}
              highlight={search.examen}
              onEdit={() => setEditing(subject)}
              onAverage={() => setAverageFor(subject)}
              onAddGrade={() => setGradeDraft({ subject })}
              onEditGrade={(grade) => setGradeDraft({ subject, grade })}
              onGrade={(id, patch) =>
                setExams((current) => current.map((e) => (e.id === id ? { ...e, ...patch } : e)))
              }
            />
          ))}
          {withoutSubject.length ? (
            <section className="surface-card">
              <h2 className="section-title">Exámenes sin asignatura</h2>
              <p className="mb-3 text-xs text-muted-foreground">
                Son de antes de las asignaturas. Edítalos en Mi horario para asignarles una.
              </p>
              <ul className="grid gap-2">
                {withoutSubject.map((exam) => (
                  <li key={exam.id} className="text-sm">
                    📝 {examName(exam)} · {shortDate(new Date(exam.starts_at))}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
      <SubjectDialog value={editing} onClose={() => setEditing(null)} />
      <GradeDialog draft={gradeDraft} onClose={() => setGradeDraft(null)} />
      <AverageDialog
        subject={averageFor}
        entries={averageFor ? (entriesBySubject.get(averageFor.id) ?? []) : []}
        onClose={() => setAverageFor(null)}
      />
    </AppShell>
  );
}

function SubjectCard({
  subject,
  entries,
  highlight,
  onEdit,
  onAverage,
  onAddGrade,
  onEditGrade,
  onGrade,
}: {
  subject: Subject;
  entries: Entry[];
  highlight?: string | undefined;
  onEdit: () => void;
  onAverage: () => void;
  onAddGrade: () => void;
  onEditGrade: (grade: SubjectGrade) => void;
  onGrade: (id: string, patch: Partial<ScheduleItem>) => void;
}) {
  const groups = groupEntries(entries, subject.period_type);
  const typeLabel = PERIOD_TYPES.find((type) => type.id === subject.period_type)?.label ?? "";
  return (
    <section className="surface-card subject-card">
      <div className="flex items-center gap-3">
        <span className="subject-emoji" aria-hidden>
          {subject.emoji || "📘"}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-lg font-bold">{subject.name}</h2>
          <p className="text-xs text-muted-foreground">{typeLabel}</p>
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={onEdit}
          aria-label={`Editar ${subject.name}`}
        >
          <Pencil />
        </Button>
      </div>
      {groups.length ? (
        <div className="mt-3 grid gap-4">
          {groups.map((group) => {
            const average = weightedAverage(group.entries);
            const assigned = group.entries.reduce((sum, entry) => sum + (entry.weight ?? 0), 0);
            return (
              <div key={group.key}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {group.label}
                  </h3>
                  <span className="subject-average">
                    Media{" "}
                    <strong>
                      {formatGrade(average === null ? null : Math.round(average * 100) / 100)}
                    </strong>
                  </span>
                </div>
                <ul className="grid gap-2">
                  {group.entries.map((entry) =>
                    entry.exam ? (
                      <ExamRow
                        key={entry.id}
                        exam={entry.exam}
                        highlight={entry.id === highlight}
                        onGrade={onGrade}
                      />
                    ) : (
                      <ManualRow
                        key={entry.id}
                        entry={entry}
                        onEdit={() => entry.manual && onEditGrade(entry.manual)}
                      />
                    ),
                  )}
                </ul>
                {assigned > 0 ? (
                  <p
                    className="subject-assigned"
                    data-over={assigned > 100 || undefined}
                    data-full={assigned === 100 || undefined}
                  >
                    Asignado {formatGrade(assigned)} % de 100 %
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          Sin notas todavía. Crea un examen en Mi horario con esta asignatura o añade una nota a
          mano (trabajos, prácticas…).
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" className="rounded-full" onClick={onAddGrade}>
          <Plus /> Añadir nota
        </Button>
        {entries.some((entry) => entry.grade !== null) ? (
          <Button variant="ghost" className="rounded-full" onClick={onAverage}>
            <Calculator /> Calcular media
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function ManualRow({ entry, onEdit }: { entry: Entry; onEdit: () => void }) {
  return (
    <li>
      <button type="button" className="exam-row exam-row-manual w-full text-left" onClick={onEdit}>
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-sm">✍️ {entry.name}</strong>
          <span className="text-xs text-muted-foreground">
            {shortDate(entry.date)}
            {entry.weight ? ` · ${formatGrade(entry.weight)} %` : ""} · nota a mano
          </span>
        </span>
        <span className="manual-grade">{formatGrade(entry.grade)}</span>
      </button>
    </li>
  );
}

function ExamRow({
  exam,
  highlight,
  onGrade,
}: {
  exam: ScheduleItem;
  highlight: boolean;
  onGrade: (id: string, patch: Partial<ScheduleItem>) => void;
}) {
  const { setGrades } = useSchedule();
  const [error, setError] = useState("");
  const past = new Date(exam.ends_at).getTime() < Date.now();

  async function save(field: "expected_grade" | "actual_grade", raw: string) {
    const value = parseGrade(raw);
    if (value !== null && (Number.isNaN(value) || value < 0 || value > 10)) {
      setError("La nota va de 0 a 10.");
      return;
    }
    if (value === exam[field]) return;
    setError("");
    try {
      await setGrades(exam.id, { [field]: value });
      onGrade(exam.id, { [field]: value });
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo guardar la nota."));
    }
  }

  return (
    <li id={`exam-${exam.id}`} className="exam-row" data-highlight={highlight || undefined}>
      <div className="min-w-0 flex-1">
        <strong className="block truncate text-sm">📝 {exam.title || "Examen"}</strong>
        <span className="text-xs text-muted-foreground">
          {shortDate(new Date(exam.starts_at))}
          {exam.weight ? ` · ${formatGrade(Number(exam.weight))} %` : ""}
          {!past ? " · pendiente" : ""}
        </span>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
      <label className="grade-field">
        <span>Esperada</span>
        <input
          inputMode="decimal"
          placeholder="—"
          defaultValue={exam.expected_grade?.toLocaleString("es-ES") ?? ""}
          onBlur={(event) => void save("expected_grade", event.currentTarget.value)}
        />
      </label>
      <label className="grade-field grade-field-real">
        <span>Real</span>
        <input
          inputMode="decimal"
          placeholder="—"
          defaultValue={exam.actual_grade?.toLocaleString("es-ES") ?? ""}
          disabled={!past}
          onBlur={(event) => void save("actual_grade", event.currentTarget.value)}
        />
      </label>
    </li>
  );
}

function GradeDialog({
  draft,
  onClose,
}: {
  draft: { subject: Subject; grade?: SubjectGrade } | null;
  onClose: () => void;
}) {
  const { saveGrade, deleteGrade } = useSchedule();
  const [term, setTerm] = useState<Term | "">("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const subject = draft?.subject;
  const options = termOptions(subject?.period_type);
  useEffect(() => {
    if (!draft) return;
    savingRef.current = false;
    setSaving(false);
    setError("");
    setTerm(
      (draft.grade?.term as Term | undefined) ??
        (draft.subject.period_type === "anual" ? "anual" : ""),
    );
  }, [draft]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || savingRef.current) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const grade = parseGrade(String(data.get("grade") ?? ""));
    const weight = parseGrade(String(data.get("weight") ?? ""));
    const date = String(data.get("date") ?? "");
    if (!name) return setError("Ponle un nombre (por ejemplo, «Trabajo en grupo»).");
    const annual = draft.subject.period_type === "anual";
    if (!term && !annual) return setError("Elige a qué periodo cuenta.");
    if (grade === null || Number.isNaN(grade) || grade < 0 || grade > 10) {
      return setError("La nota va de 0 a 10.");
    }
    if (weight !== null && (Number.isNaN(weight) || weight <= 0 || weight > 100)) {
      return setError("El porcentaje tiene que estar entre 1 y 100.");
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveGrade({
        ...(draft.grade ? { id: draft.grade.id } : {}),
        subject_id: draft.subject.id,
        name,
        term: annual ? "anual" : term,
        weight,
        grade,
        graded_on: date || new Date().toISOString().slice(0, 10),
      });
      onClose();
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo guardar la nota."));
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm rounded-3xl">
        {draft && subject ? (
          <form onSubmit={save} key={draft.grade?.id ?? "new"}>
            <DialogHeader>
              <DialogTitle className="font-display">
                {draft.grade ? "Editar nota" : "Añadir nota"} · {subject.name}
              </DialogTitle>
              <DialogDescription>
                Trabajos, prácticas, exposiciones… lo que cuente para la nota.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid min-w-0 gap-3 [&>*]:min-w-0">
              <div className="grid gap-1.5">
                <Label htmlFor="grade-name">Nombre</Label>
                <Input
                  id="grade-name"
                  name="name"
                  maxLength={60}
                  placeholder="Trabajo en grupo"
                  defaultValue={draft.grade?.name ?? ""}
                />
              </div>
              {options.length > 1 ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="grade-term">Cuenta para</Label>
                  <select
                    id="grade-term"
                    className="schedule-select"
                    value={term}
                    onChange={(event) => setTerm(event.target.value as Term)}
                  >
                    <option value="">Elige…</option>
                    {options.map((key) => (
                      <option key={key} value={key}>
                        {termLabel(key, subject.period_type)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
                <div className="grid gap-1.5">
                  <Label htmlFor="grade-value">Nota</Label>
                  <Input
                    id="grade-value"
                    name="grade"
                    inputMode="decimal"
                    placeholder="8,5"
                    defaultValue={
                      draft.grade ? Number(draft.grade.grade).toLocaleString("es-ES") : ""
                    }
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="grade-weight">Vale</Label>
                  <div className="relative">
                    <Input
                      id="grade-weight"
                      name="weight"
                      inputMode="decimal"
                      placeholder="20"
                      className="pr-7"
                      defaultValue={
                        draft.grade?.weight
                          ? Number(draft.grade.weight).toLocaleString("es-ES")
                          : ""
                      }
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      %
                    </span>
                  </div>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="grade-date">Fecha</Label>
                <Input
                  id="grade-date"
                  name="date"
                  type="date"
                  className="min-w-0"
                  defaultValue={draft.grade?.graded_on ?? new Date().toISOString().slice(0, 10)}
                />
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
            <DialogFooter className="mt-6 gap-2">
              {draft.grade ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive"
                  onClick={async () => {
                    if (!draft.grade || !window.confirm(`¿Eliminar la nota «${draft.grade.name}»?`))
                      return;
                    try {
                      await deleteGrade(draft.grade.id);
                      onClose();
                    } catch (caught) {
                      setError(friendlyError(caught, "No se pudo eliminar."));
                    }
                  }}
                >
                  <Trash2 /> Eliminar
                </Button>
              ) : null}
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando…" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SubjectDialog({ value, onClose }: { value: Subject | "new" | null; onClose: () => void }) {
  const { saveSubject, deleteSubject } = useSchedule();
  const [emoji, setEmoji] = useState<string | null>(null);
  const [periodType, setPeriodType] = useState<PeriodType>("cuatrimestre");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const subject = value && value !== "new" ? value : null;
  useEffect(() => {
    if (!value) return;
    savingRef.current = false;
    setSaving(false);
    setError("");
    setEmoji(subject?.emoji ?? null);
    setPeriodType((subject?.period_type as PeriodType | undefined) ?? "cuatrimestre");
  }, [value, subject]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (!name) {
      setError("Ponle un nombre.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveSubject({
        ...(subject ? { id: subject.id } : {}),
        name,
        emoji,
        color: null,
        period_type: periodType,
      });
      onClose();
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo guardar. ¿Ya existe una con ese nombre?"));
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(value)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm rounded-3xl">
        <form onSubmit={save} key={subject?.id ?? "new"}>
          <DialogHeader>
            <DialogTitle className="font-display">
              {subject ? "Editar asignatura" : "Nueva asignatura"}
            </DialogTitle>
            <DialogDescription>
              Se registra una vez y la eliges al crear sus exámenes.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="subject-name">Nombre</Label>
              <Input
                id="subject-name"
                name="name"
                maxLength={60}
                placeholder="Anatomía II"
                defaultValue={subject?.name ?? ""}
                autoFocus
              />
            </div>
            <div className="grid gap-1.5">
              <Label>¿Cómo va?</Label>
              <div
                className="period-type-grid"
                role="radiogroup"
                aria-label="Cómo va la asignatura"
              >
                {PERIOD_TYPES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={periodType === option.id}
                    className="period-type-option"
                    onClick={() => setPeriodType(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Emoji</Label>
              <div className="subject-emoji-grid" role="radiogroup" aria-label="Emoji">
                {EMOJIS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={emoji === option}
                    className="subject-emoji-option"
                    onClick={() => setEmoji(emoji === option ? null : option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className="mt-6 gap-2">
            {subject ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={async () => {
                  if (
                    !window.confirm(
                      `¿Eliminar «${subject.name}»? Sus exámenes se quedan en el horario, sin asignatura, y se borran sus notas a mano.`,
                    )
                  )
                    return;
                  try {
                    await deleteSubject(subject.id);
                    onClose();
                  } catch (caught) {
                    setError(friendlyError(caught, "No se pudo eliminar."));
                  }
                }}
              >
                <Trash2 /> Eliminar
              </Button>
            ) : null}
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AverageDialog({
  subject,
  entries,
  onClose,
}: {
  subject: Subject | null;
  entries: Entry[];
  onClose: () => void;
}) {
  const graded = entries.filter((entry) => entry.grade !== null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (subject) setSelected(new Set(graded.map((entry) => entry.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject]);
  const average = weightedAverage(graded.filter((entry) => selected.has(entry.id)));
  return (
    <Dialog open={Boolean(subject)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display">Media de {subject?.name}</DialogTitle>
          <DialogDescription>
            Con las notas reales y las añadidas a mano. Si tienen porcentaje, la media es ponderada.
          </DialogDescription>
        </DialogHeader>
        {graded.length && subject ? (
          <>
            <ul className="mt-3 grid gap-2">
              {groupEntries(graded, subject.period_type).map((group) => (
                <li key={group.key}>
                  <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {group.label}
                  </p>
                  {group.entries.map((entry) => (
                    <label key={entry.id} className="average-option">
                      <input
                        type="checkbox"
                        checked={selected.has(entry.id)}
                        onChange={(event) => {
                          const next = new Set(selected);
                          if (event.target.checked) next.add(entry.id);
                          else next.delete(entry.id);
                          setSelected(next);
                        }}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {entry.exam ? "📝" : "✍️"} {entry.name}
                      </span>
                      {entry.weight ? (
                        <span className="text-xs text-muted-foreground">
                          {formatGrade(entry.weight)} %
                        </span>
                      ) : null}
                      <strong>{formatGrade(entry.grade)}</strong>
                    </label>
                  ))}
                </li>
              ))}
            </ul>
            <div className="average-result">
              <span>Media</span>
              <strong>
                {average === null ? "—" : formatGrade(Math.round(average * 100) / 100)}
              </strong>
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Aún no hay notas en esta asignatura.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------- "Puntúa tu examen" ----------

const DISMISS_KEY = "connect-hearts:grade-later";

/**
 * Al abrir la app después de un examen sin nota esperada, pregunta qué tal ha ido.
 * "Más tarde" lo pospone hasta la próxima vez que se abra la app.
 */
function subjectName(exam: ScheduleItem, subjects: Subject[]) {
  return subjects.find((subject) => subject.id === exam.subject_id)?.name ?? exam.title ?? "examen";
}

export function GradePrompt() {
  const { items, setGrades, subjects } = useSchedule();
  const navigate = useNavigate();
  const [skipped, setSkipped] = useState<string[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(DISMISS_KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const now = Date.now();
  const exam = items.find(
    (item) =>
      item.kind === "exam" &&
      item.expected_grade === null &&
      new Date(item.ends_at).getTime() < now &&
      new Date(item.ends_at).getTime() > now - 30 * 86_400_000 &&
      !skipped.includes(item.id),
  );

  function later() {
    if (!exam) return;
    const next = [...skipped, exam.id];
    setSkipped(next);
    try {
      sessionStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      // Sin sessionStorage se volverá a preguntar al recargar.
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!exam || saving) return;
    const raw = String(new FormData(event.currentTarget).get("grade") ?? "")
      .replace(",", ".")
      .trim();
    const value = Number(raw);
    if (!raw || !Number.isFinite(value) || value < 0 || value > 10) {
      setError("Pon una nota de 0 a 10.");
      return;
    }
    setSaving(true);
    try {
      await setGrades(exam.id, { expected_grade: value });
      setError("");
      void navigate({ to: "/asignaturas", search: { examen: exam.id } as never });
    } catch (caught) {
      setError(friendlyError(caught, "No se pudo guardar."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={Boolean(exam)} onOpenChange={(open) => !open && later()}>
      <DialogContent className="max-w-sm rounded-3xl">
        {exam ? (
          <form onSubmit={save} key={exam.id}>
            <DialogHeader>
              <p className="text-4xl" aria-hidden>
                📝
              </p>
              <DialogTitle className="font-display">
                Puntúa tu examen de {subjectName(exam, subjects)}
              </DialogTitle>
              <DialogDescription>
                ¿Qué nota crees que vas a sacar? La real la pondrás cuando salga.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid gap-1.5">
              <Label htmlFor="grade-expected">Nota esperada (0–10)</Label>
              <Input
                id="grade-expected"
                name="grade"
                inputMode="decimal"
                placeholder="7,5"
                autoFocus
              />
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>
            <DialogFooter className="mt-6 gap-2">
              <Button type="button" variant="ghost" onClick={later}>
                Más tarde
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando…" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
