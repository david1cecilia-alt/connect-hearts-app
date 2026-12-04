-- El estado "Ocupado" pasa a ser "Enamorado/a". Renombrar el valor conserva los datos existentes.
ALTER TYPE public.mood_id RENAME VALUE 'busy' TO 'love';
