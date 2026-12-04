-- Sección "Mi horario": eventos personales de cada miembro.
--
-- Cada fila es de un único dueño y nadie más puede verla (ni siquiera la pareja):
-- a la pareja solo le llegarán avisos que envía el servidor (fase 2).
-- Solo añade objetos nuevos; no cambia ni borra nada existente.

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

CREATE TYPE public.schedule_kind AS ENUM ('study', 'exam', 'practice', 'work', 'personal');

CREATE TABLE public.schedule_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  kind public.schedule_kind NOT NULL,
  title text CHECK (title IS NULL OR char_length(title) BETWEEN 1 AND 80),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schedule_items_valid_range
    CHECK (ends_at > starts_at AND ends_at - starts_at <= interval '24 hours'),
  -- Las franjas de un mismo dueño no se pueden pisar ('[)': una puede empezar justo cuando acaba otra).
  CONSTRAINT schedule_items_no_overlap
    EXCLUDE USING gist (owner_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
);

CREATE INDEX schedule_items_owner_starts_idx ON public.schedule_items (owner_id, starts_at);

CREATE TRIGGER schedule_items_touch_updated_at BEFORE UPDATE ON public.schedule_items
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.schedule_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.schedule_items FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.schedule_items TO authenticated;
GRANT UPDATE (kind, title, starts_at, ends_at, notes) ON public.schedule_items TO authenticated;
GRANT ALL ON public.schedule_items TO service_role;

CREATE POLICY "Owner views own schedule" ON public.schedule_items
FOR SELECT TO authenticated
USING (owner_id = (SELECT auth.uid()) AND public.is_authorized_member());

CREATE POLICY "Owner creates own schedule" ON public.schedule_items
FOR INSERT TO authenticated
WITH CHECK (owner_id = (SELECT auth.uid()) AND public.is_authorized_member());

CREATE POLICY "Owner updates own schedule" ON public.schedule_items
FOR UPDATE TO authenticated
USING (owner_id = (SELECT auth.uid()) AND public.is_authorized_member())
WITH CHECK (owner_id = (SELECT auth.uid()) AND public.is_authorized_member());

CREATE POLICY "Owner deletes own schedule" ON public.schedule_items
FOR DELETE TO authenticated
USING (owner_id = (SELECT auth.uid()) AND public.is_authorized_member());

ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule_items;
