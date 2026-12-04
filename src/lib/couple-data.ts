export type MoodId = "happy" | "good" | "calm" | "tired" | "sad" | "angry" | "sick" | "love";
export type CharacterId = "mimo" | "luma" | "pipo" | "nube" | "tano" | "flora";

export const moods: { id: MoodId; label: string; labelF: string; symbol: string }[] = [
  { id: "happy", label: "Feliz", labelF: "Feliz", symbol: "♥" },
  { id: "good", label: "Bien", labelF: "Bien", symbol: "●" },
  { id: "calm", label: "En calma", labelF: "En calma", symbol: "≈" },
  { id: "tired", label: "Cansado", labelF: "Cansada", symbol: "z" },
  { id: "sad", label: "Triste", labelF: "Triste", symbol: "·" },
  { id: "angry", label: "Enfadado", labelF: "Enfadada", symbol: "!" },
  { id: "sick", label: "Enfermo", labelF: "Enferma", symbol: "+" },
  { id: "love", label: "Enamorado", labelF: "Enamorada", symbol: "♡" },
];

export const characters: { id: CharacterId; name: string; personality: string }[] = [
  { id: "mimo", name: "Mimo", personality: "Cariñoso y optimista" },
  { id: "luma", name: "Luma", personality: "Curiosa y luminosa" },
  { id: "pipo", name: "Pipo", personality: "Leal y aventurero" },
  { id: "nube", name: "Nube", personality: "Serena y soñadora" },
  { id: "tano", name: "Tano", personality: "Atento y resolutivo" },
  { id: "flora", name: "Flora", personality: "Dulce y creativa" },
];

export type CoupleState = {
  name: string;
  character: CharacterId;
  mood: MoodId;
  moodChangedAt: number;
  companionRequested: boolean;
  notifications: boolean;
};

export const defaultState: CoupleState = {
  name: "Persona A",
  character: "mimo",
  mood: "happy",
  moodChangedAt: Date.now() - 25 * 60_000,
  companionRequested: false,
  notifications: true,
};

export const partner = {
  name: "Pareja",
  character: "luma" as CharacterId,
  mood: "love" as MoodId,
  moodChangedAt: Date.now() - 4 * 60_000,
};

export const demoEvents = [
  {
    id: 1,
    title: "Cena virtual",
    date: "Mañana",
    time: "20:00",
    duration: "45 min",
    author: "Pareja",
    note: "Elegimos receta antes de la llamada",
    tone: "coral",
  },
  {
    id: 2,
    title: "Ver película juntos",
    date: "Sábado, 19 sep",
    time: "22:00",
    duration: "2 h",
    author: "Persona A",
    note: "Pendiente elegir película",
    tone: "lav",
  },
  {
    id: 3,
    title: "Examen de Pareja",
    date: "Lunes, 21 sep",
    time: "09:30",
    duration: "",
    author: "Pareja",
    note: "Mandar mensaje de ánimo",
    tone: "sage",
  },
];

export const demoMessages = [
  {
    id: 1,
    from: "partner",
    text: "¡Buenos días! Hoy voy a estar bastante ocupada, pero te leo cuando pueda.",
    time: "09:12",
    read: true,
  },
  { id: 2, from: "user", text: "Sin problema. Mucho ánimo con todo ♥", time: "09:18", read: true },
  {
    id: 3,
    from: "partner",
    text: "Gracias. ¿Mantenemos la cena virtual de mañana?",
    time: "10:04",
    read: true,
  },
  {
    id: 4,
    from: "user",
    text: "Sí, tengo muchas ganas. A las ocho me viene perfecto.",
    time: "10:06",
    read: true,
  },
];

export function getMood(id: MoodId) {
  return moods.find((mood) => mood.id === id) ?? moods[1]!;
}

/** Etiqueta del estado en masculino o femenino ("Cansado" / "Cansada"). */
export function moodLabel(id: MoodId, female = false) {
  const mood = getMood(id);
  return female ? mood.labelF : mood.label;
}
