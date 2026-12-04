-- Asignaturas por cuatrimestre, trimestre o anuales, y notas añadidas a mano (trabajos, prácticas…).
-- Solo añade columnas y una tabla nueva; no borra ni cambia datos existentes.

-- Cómo se divide cada asignatura.
ALTER TABLE public.subjects
  ADD COLUMN period_type text NOT NULL DEFAULT 'cuatrimestre'
    CHECK (period_type IN ('cuatrimestre', 'trimestre', 'anual'));
GRANT UPDATE (period_type) ON public.subjects TO authenticated;

-- Los exámenes pueden ir a un 3er trimestre.
ALTER TABLE public.schedule_items DROP CONSTRAINT IF EXISTS schedule_items_term_check;
ALTER TABLE public.schedule_items
  ADD CONSTRAINT schedule_items_term_check CHECK (term IS NULL OR term IN ('1', '2', '3', 'anual'));

-- Notas a mano dentro de una asignatura (no son exámenes del horario).
CREATE TABLE public.subject_grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  term text NOT NULL CHECK (term IN ('1', '2', '3', 'anual')),
  weight numeric(5, 2) CHECK (weight IS NULL OR (weight > 0 AND weight <= 100)),
  grade numeric(4, 2) NOT NULL CHECK (grade BETWEEN 0 AND 10),
  graded_on date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subject_grades_subject_idx ON public.subject_grades (subject_id);

-- La asignatura tiene que ser del mismo dueño.
CREATE OR REPLACE FUNCTION public.check_subject_grade_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.subjects s WHERE s.id = NEW.subject_id AND s.owner_id = NEW.owner_id
  ) THEN
    RAISE EXCEPTION 'subject does not belong to owner';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_subject_grade_owner() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER subject_grades_owner BEFORE INSERT OR UPDATE OF subject_id ON public.subject_grades
FOR EACH ROW EXECUTE FUNCTION public.check_subject_grade_owner();

ALTER TABLE public.subject_grades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.subject_grades FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.subject_grades TO authenticated;
GRANT UPDATE (name, term, weight, grade, graded_on) ON public.subject_grades TO authenticated;
GRANT ALL ON public.subject_grades TO service_role;

CREATE POLICY "Owner manages own subject grades" ON public.subject_grades
FOR ALL TO authenticated
USING (owner_id = (SELECT auth.uid()) AND public.is_authorized_member())
WITH CHECK (owner_id = (SELECT auth.uid()) AND public.is_authorized_member());

ALTER PUBLICATION supabase_realtime ADD TABLE public.subject_grades;
