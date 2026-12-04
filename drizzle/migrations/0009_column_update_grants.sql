-- Permisos de UPDATE por columna.
--
-- Antes, "authenticated" podía hacer UPDATE de cualquier columna; solo RLS decidía qué filas.
-- Eso permitía, por ejemplo, que quien recibe un mensaje cambiase su texto desde la API
-- (la política de "marcar como leído" deja actualizar la fila entera).
-- Ahora cada tabla solo deja cambiar las columnas que usa la app. No se borra ni cambia ningún dato.
-- Los triggers (mood_changed_at, updated_at, nombres fijos) y las funciones SECURITY DEFINER
-- no dependen de estos permisos.

REVOKE UPDATE ON public.messages, public.alerts, public.profiles, public.events, public.special_dates
  FROM anon, authenticated;

-- Chat y avisos: solo marcar como leído.
GRANT UPDATE (read_at) ON public.messages TO authenticated;
GRANT UPDATE (read_at) ON public.alerts TO authenticated;

-- Perfil: lo que se cambia desde Ajustes (el nombre lo fija igualmente un trigger).
GRANT UPDATE (display_name, character, mood, notifications_enabled) ON public.profiles TO authenticated;

-- Agenda y fechas especiales: el contenido, no la pareja ni quién lo creó.
GRANT UPDATE (title, starts_at, duration_minutes, notes) ON public.events TO authenticated;
GRANT UPDATE (title, kind, month, day, year) ON public.special_dates TO authenticated;

-- Tablas que la app nunca actualiza directamente (RLS ya lo bloqueaba; esto es una segunda barrera).
REVOKE UPDATE ON public.couples, public.couple_members, public.mood_history,
  public.couple_join_attempts, public.authorized_members, public.push_subscriptions
  FROM anon, authenticated;
