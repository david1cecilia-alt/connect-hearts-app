# Connect Hearts

App web instalable (PWA) para dos personas que viven lejos: compartir el estado de ánimo con personajes propios, chatear con stickers, mandar un aviso de "te necesito", llevar una agenda y un horario compartidos y no olvidar las fechas especiales. Se instala en iPhone, Android y Windows y manda notificaciones push.

La uso en privado con mi pareja. Este repositorio es la versión pública del código: los correos, los nombres y las imágenes personales de los personajes no están aquí. En su lugar hay personajes genéricos y los datos de los dos miembros se configuran con variables de entorno.

![Pantalla de inicio de sesión](docs/capturas/login.webp)

## Qué hace

- **Estado de ánimo** con personajes: 6 atuendos y 8 estados por persona. El otro lo ve al momento (Supabase Realtime) y recibe una notificación.
- **Chat** con stickers de los propios personajes.
- **Aviso "te necesito"** que suena en el móvil del otro y se repite hasta que lo ve.
- **Agenda y horario compartidos**, con avisos antes de cada evento y detección de solapes.
- **Asignaturas y resúmenes** para organizar el estudio.
- **Fechas especiales** (aniversario, cumpleaños) con recordatorio.

![Los 8 estados de un personaje genérico](docs/capturas/estados.webp)

## Tecnología

- **Frontend:** TanStack Start (React 19) y Tailwind 4, desplegado en Vercel.
- **Backend:** Supabase: PostgreSQL con RLS, Auth, Realtime, una Edge Function para las notificaciones push, pg_cron para los avisos programados y Vault para los secretos.
- **Esquema:** migraciones SQL en `drizzle/migrations/`, aplicadas en orden.

## Seguridad

- Solo pueden entrar los dos correos de `public.authorized_members`. Lo exige la base de datos, no solo la interfaz.
- Todas las tablas tienen RLS: cada persona solo ve sus datos y los de su pareja.
- Las invitaciones se crean en el servidor con límite de intentos, y solo se aceptan redirecciones a orígenes exactos (localhost y `SITE_URL`), sin comodines.
- Las claves VAPID y el secreto de las notificaciones están en Supabase Vault. La clave `service_role` solo existe en el servidor (Vercel), nunca en el navegador.
- Los stickers se guardan como texto (`sticker:a/luma/love`) y solo se pintan combinaciones que existen en la app; cualquier otro valor se ignora.

## Imágenes personales sin subirlas

Los personajes se cargan de `src/assets/characters/<a|b>/<atuendo>-<estado>.webp`. Si existe la carpeta `src/assets/personal/<a|b>/` con los mismos nombres de archivo, la app usa esas imágenes en su lugar. Esa carpeta está en `.gitignore`, así que las imágenes reales nunca llegan al repositorio.

## Probarlo

No hay demo pública: la app necesita un proyecto de Supabase y está pensada para dos cuentas concretas.

1. Crea un proyecto en Supabase y ejecuta las migraciones de `drizzle/migrations/` en orden.
2. Añade los dos correos a `public.authorized_members`.
3. Copia `.env.example` como `.env` y rellena la URL, la clave publishable y los datos de los dos miembros.
4. Para las notificaciones, despliega `supabase/functions/push` y define `APP_ORIGIN` y `FEMININE_NAMES`.

```bash
bun install
bun run dev
```

## Cómo lo hice

La empecé con Lovable y después la seguí desarrollando con ayuda de herramientas de IA, revisando y probando cada cambio en el uso diario. La parte de seguridad (lista de cuentas autorizadas en la base de datos, RLS en todas las tablas y secretos en Vault) es lo que más cuidé, porque guarda datos personales.

## Limitaciones

- No hay tests automáticos.
- Está hecha para exactamente dos personas; no sirve para grupos.
- Sin conexión no funciona: se puede instalar, pero no guarda nada en caché.

## Estructura

| Ruta | Qué hay |
| --- | --- |
| `src/routes/` | Páginas (inicio, estado, personajes, agenda, horario, chat, ajustes, login) |
| `src/components/` | Interfaz; la mayor parte está en `AppPages.tsx` y `Schedule.tsx` |
| `src/lib/couple-store.tsx` | Estado compartido, carga de datos y tiempo real |
| `src/lib/members.ts` | Los dos miembros, leídos de variables de entorno |
| `src/lib/member-a-characters.ts`, `member-b-characters.ts` | Atuendos de cada personaje |
| `src/lib/push.ts`, `public/sw.js` | Suscripción y service worker de las notificaciones |
| `supabase/functions/push/` | Edge Function que envía las notificaciones |
| `drizzle/migrations/` | Esquema SQL |
| `.github/workflows/supabase-keepalive.yml` | Petición periódica para que Supabase gratis no se pause |
