// Sonido y vibración en bucle del aviso "Necesito que estés conmigo".
//
// Solo funciona con la app abierta: con la app cerrada avisan las notificaciones
// push (que repite el servidor). Los sonidos se generan con Web Audio, sin archivos.
// Los navegadores no dejan sonar audio hasta que se toca la página una vez:
// unlockAudio() se llama en el primer toque para dejarlo preparado.

export type AlertSoundId = "latido" | "timbre" | "campanita" | "melodia" | "vibracion";

export const alertSounds: Array<{ id: AlertSoundId; label: string; description: string }> = [
  { id: "latido", label: "Latido", description: "Dos golpes suaves, como un corazón." },
  { id: "timbre", label: "Timbre", description: "Tono de llamada clásico." },
  { id: "campanita", label: "Campanita", description: "Un «ding» agudo y claro." },
  { id: "melodia", label: "Melodía", description: "Tres notas que suben." },
  { id: "vibracion", label: "Solo vibración", description: "Sin sonido (vibra en Android)." },
];

const STORAGE_KEY = "connect-hearts:alert-sound";
const DEFAULT_SOUND: AlertSoundId = "latido";
/** Duración de un ciclo del bucle, en milisegundos. */
const CYCLE_MS = 2200;
const VIBRATION: number[] = [450, 150, 450];

/** Sonido elegido en este dispositivo. */
export function getAlertSound(): AlertSoundId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (alertSounds.some((sound) => sound.id === saved)) return saved as AlertSoundId;
  } catch {
    // localStorage no disponible: se usa el sonido por defecto.
  }
  return DEFAULT_SOUND;
}

export function setAlertSound(id: AlertSoundId) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Sin localStorage no se recuerda, pero no pasa nada.
  }
}

export function canVibrate() {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

// ---- Audio ----------------------------------------------------------------

let context: AudioContext | null = null;
let output: AudioNode | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    // Un compresor evita que varios tonos juntos saturen el altavoz del móvil.
    const compressor = context.createDynamicsCompressor();
    const master = context.createGain();
    master.gain.value = 0.8;
    compressor.connect(master).connect(context.destination);
    output = compressor;
  }
  return context;
}

/** Contexto de audio compartido (y su salida con compresor) para otros sonidos de la app. */
export function sharedAudio() {
  const ctx = audio();
  return ctx && output ? { ctx, out: output } : null;
}

/** Se llama en el primer toque: los navegadores solo dejan sonar audio tras un gesto. */
export function unlockAudio() {
  const ctx = audio();
  if (!ctx) return;
  if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  // Un búfer en silencio termina de "despertar" el audio en Safari (iPhone).
  const silent = ctx.createBufferSource();
  silent.buffer = ctx.createBuffer(1, 1, 22050);
  silent.connect(ctx.destination);
  silent.start(0);
}

type Tone = {
  freq: number;
  start: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
  /** Frecuencia final (para golpes que bajan de tono). */
  endFreq?: number;
};

function tone(
  ctx: AudioContext,
  { freq, start, duration, type = "sine", volume = 0.5, endFreq }: Tone,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
  // Ataque rápido y caída exponencial: suena a "golpe" en vez de a pitido.
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(output ?? ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

function playPattern(id: AlertSoundId) {
  if (id === "vibracion") return;
  const ctx = audio();
  // Si aún no se ha tocado la página, el audio está pausado: no se acumulan sonidos.
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime + 0.02;
  switch (id) {
    case "latido":
      // Los altavoces del móvil no dan graves profundos: se mezcla un tono medio.
      for (const offset of [0, 0.28]) {
        tone(ctx, {
          freq: 150,
          endFreq: 70,
          start: t + offset,
          duration: 0.22,
          type: "triangle",
          volume: 0.9,
        });
        tone(ctx, { freq: 300, endFreq: 140, start: t + offset, duration: 0.12, volume: 0.35 });
      }
      break;
    case "timbre":
      // Dos ráfagas de 440 + 480 Hz con trémolo, como un teléfono.
      for (const offset of [0, 0.55]) {
        for (let i = 0; i < 8; i++) {
          const start = t + offset + i * 0.05;
          tone(ctx, { freq: 440, start, duration: 0.045, volume: 0.32 });
          tone(ctx, { freq: 480, start, duration: 0.045, volume: 0.32 });
        }
      }
      break;
    case "campanita":
      for (const [offset, freq] of [
        [0, 1318.5],
        [0.45, 1046.5],
      ] as const) {
        tone(ctx, { freq, start: t + offset, duration: 1.1, volume: 0.45 });
        tone(ctx, { freq: freq * 2.76, start: t + offset, duration: 0.5, volume: 0.12 });
      }
      break;
    case "melodia":
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        tone(ctx, { freq, start: t + i * 0.22, duration: 0.5, type: "triangle", volume: 0.55 });
      });
      break;
  }
}

// ---- Bucle ------------------------------------------------------------------

let loop: ReturnType<typeof setInterval> | null = null;

function cycle() {
  playPattern(getAlertSound());
  if (canVibrate()) navigator.vibrate(VIBRATION);
}

/** Empieza a sonar y vibrar en bucle (si ya suena, no hace nada). */
export function startAlarm() {
  if (loop) return;
  cycle();
  loop = setInterval(cycle, CYCLE_MS);
}

export function stopAlarm() {
  if (loop) clearInterval(loop);
  loop = null;
  if (canVibrate()) navigator.vibrate(0);
}

/** Para el botón "Probar" de Ajustes: un ciclo del sonido elegido. */
export async function previewAlertSound(id: AlertSoundId) {
  unlockAudio();
  // Se espera a que el audio esté listo (resume es asíncrono) antes de sonar.
  await audio()
    ?.resume()
    .catch(() => undefined);
  playPattern(id);
  if (canVibrate()) navigator.vibrate(VIBRATION);
}
