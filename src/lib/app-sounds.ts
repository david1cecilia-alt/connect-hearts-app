// Sonidos cortos de la app (cambio de estado, aviso con la app abierta, resumen).
// Se generan con Web Audio, sin archivos, y comparten el contexto del aviso
// "Necesito que estés conmigo" (que ya se desbloquea en el primer toque).
// En el iPhone, el modo silencio también los silencia.
import { sharedAudio } from "./alert-sound";

const STORAGE_KEY = "connect-hearts:app-sounds";

export function appSoundsEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setAppSoundsEnabled(enabled: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Sin localStorage no se recuerda.
  }
}

type Note = { freq: number; at: number; dur: number; gain?: number; type?: OscillatorType };

function play(notes: Note[], force = false) {
  if (!force && !appSoundsEnabled()) return;
  const audio = sharedAudio();
  if (!audio || audio.ctx.state !== "running") return;
  const { ctx, out } = audio;
  const t0 = ctx.currentTime + 0.01;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.type ?? "sine";
    osc.frequency.value = note.freq;
    const start = t0 + note.at;
    const peak = note.gain ?? 0.18;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + note.dur + 0.05);
  }
}

/** Dos notas suaves que suben: al cambiar tu estado. */
export function playMoodSound() {
  play([
    { freq: 659.25, at: 0, dur: 0.35, gain: 0.14 },
    { freq: 987.77, at: 0.09, dur: 0.5, gain: 0.12 },
  ]);
}

/** "Ding" de aviso: cuando llega una notificación con la app abierta. */
export function playNotificationSound() {
  play([
    { freq: 1318.5, at: 0, dur: 0.6, gain: 0.12 },
    { freq: 1760, at: 0.12, dur: 0.7, gain: 0.08 },
  ]);
}

/** Golpe seco de un libro al caer (más agudo cuanto más alta la pila). */
export function playBookSound(progress: number) {
  const audio = sharedAudio();
  if (!appSoundsEnabled() || !audio || audio.ctx.state !== "running") return;
  const { ctx, out } = audio;
  const t = ctx.currentTime + 0.005;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(130 + progress * 170, t);
  osc.frequency.exponentialRampToValueAtTime(65, t + 0.09);
  gain.gain.setValueAtTime(0.22, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + 0.14);
}

/** Acorde final del resumen: alegre si se llegó al objetivo, más suave si no. */
export function playSummaryChord(reached: boolean) {
  const notes = reached ? [523.25, 659.25, 783.99, 1046.5] : [440, 523.25, 659.25];
  play(notes.map((freq, i) => ({ freq, at: i * 0.08, dur: 0.9, gain: 0.12 })));
}
