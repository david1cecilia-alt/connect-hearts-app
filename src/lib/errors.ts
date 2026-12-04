import { toast } from "sonner";

// Errores que lanza la base de datos (RAISE EXCEPTION en las migraciones) → texto para nosotros.
const KNOWN: Array<[RegExp, string]> = [
  [/schedule_items_no_overlap/i, "Esa franja se pisa con otro evento de tu horario."],
  [
    /schedule_items_valid_range/i,
    "La hora de fin tiene que ser posterior al inicio (máximo 24 h).",
  ],
  [/You already belong to a couple/i, "Ya formas parte de nuestro espacio."],
  [/private space has already been created/i, "Nuestro espacio ya está creado."],
  [/already has two members/i, "Nuestro espacio ya tiene a los dos."],
  [/Invalid invitation code/i, "Código no válido, caducado o bloqueado temporalmente."],
  [/not authorized/i, "Esta cuenta no tiene acceso a Connect Hearts."],
  [/Authentication required|JWT expired|invalid JWT/i, "La sesión ha caducado. Vuelve a entrar."],
  [/Invalid login credentials/i, "Email o contraseña incorrectos."],
  [/Email not confirmed/i, "Confirma tu email desde el correo que te enviamos."],
  [/Password should be at least (\d+)/i, "La contraseña es demasiado corta."],
  [
    /should be different from the old password/i,
    "La contraseña nueva debe ser distinta de la anterior.",
  ],
  [
    /rate limit|too many requests|for security purposes/i,
    "Demasiados intentos. Espera un momento y vuelve a probar.",
  ],
  [
    /Signups not allowed|signup.*disabled/i,
    "El registro está cerrado: solo pueden entrar nuestras dos cuentas.",
  ],
  [/Invalid push endpoint/i, "Este dispositivo no admite notificaciones."],
  [
    /Failed to fetch|NetworkError|Load failed|Network request failed|fetch failed/i,
    "Sin conexión. Revisa internet e inténtalo de nuevo.",
  ],
];

/** Convierte cualquier error en un mensaje claro en español. */
export function friendlyError(error: unknown, fallback = "No se pudo completar la acción.") {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
  if (!raw) return fallback;
  for (const [pattern, text] of KNOWN) if (pattern.test(raw)) return text;
  return raw;
}

/** Muestra el error como aviso en pantalla. */
export function notifyError(error: unknown, fallback?: string) {
  console.error(error);
  toast.error(friendlyError(error, fallback));
}

/**
 * Para acciones que se lanzan sin esperar (cambiar estado, borrar…):
 * si fallan, se avisa en pantalla en vez de fallar en silencio.
 */
export function run(action: Promise<unknown>, fallback?: string) {
  action.catch((error) => notifyError(error, fallback));
}
