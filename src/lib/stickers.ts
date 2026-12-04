import { moods, type CharacterId, type MoodId } from "./couple-data";
import { charactersFor, imagesFor, isMemberKey, memberName, type MemberKey } from "./members";

// Un sticker se guarda en messages.attachment_url como "sticker:<miembro>/<atuendo>/<estado>",
// p. ej. "sticker:a/luma/love". Solo se muestran combinaciones que existen en la app:
// cualquier otro valor se ignora (no se pinta nada que venga del exterior).
export type StickerRef = { member: MemberKey; character: CharacterId; mood: MoodId };

const PREFIX = "sticker:";
const MOOD_IDS = moods.map((m) => m.id);
const EMOJI: Record<MoodId, string> = {
  happy: "😄",
  good: "🙂",
  calm: "😌",
  tired: "😴",
  sad: "😢",
  angry: "😠",
  sick: "🤒",
  love: "😍",
};

export function stickerKey(ref: StickerRef) {
  return `${PREFIX}${ref.member}/${ref.character}/${ref.mood}`;
}

export function parseSticker(value?: string | null): StickerRef | null {
  if (!value?.startsWith(PREFIX)) return null;
  const [member, character, mood] = value.slice(PREFIX.length).split("/");
  if (!member || !isMemberKey(member)) return null;
  if (!MOOD_IDS.includes(mood as MoodId)) return null;
  const url = imagesFor(member)?.[character as CharacterId]?.[mood as MoodId];
  return url ? { member, character: character as CharacterId, mood: mood as MoodId } : null;
}

export function stickerUrl(ref: StickerRef) {
  return imagesFor(ref.member)?.[ref.character]?.[ref.mood];
}

/** Texto que acompaña al sticker (lo que se ve en la notificación). */
export function stickerText(ref: StickerRef) {
  return `${EMOJI[ref.mood]} Sticker`;
}

export type StickerCollection = {
  key: string;
  member: MemberKey;
  character: CharacterId;
  title: string;
  stickers: StickerRef[];
};

export function collectionsFor(member: MemberKey): StickerCollection[] {
  return charactersFor(member).map((c) => ({
    key: `${member}/${c.id}`,
    member,
    character: c.id,
    title: `${memberName(member)} · ${c.name}`,
    stickers: MOOD_IDS.map((mood) => ({ member, character: c.id, mood })),
  }));
}

// "Recientes": últimos 8 enviados, guardados en este dispositivo.
const RECENT_LIMIT = 8;
const recentKey = (userId: string) => `connect-hearts:stickers:recent:${userId}`;

export function loadRecent(userId: string): StickerRef[] {
  try {
    const raw = JSON.parse(localStorage.getItem(recentKey(userId)) ?? "[]") as string[];
    return raw.map(parseSticker).filter((r): r is StickerRef => r !== null);
  } catch {
    return [];
  }
}

export function pushRecent(userId: string, ref: StickerRef): StickerRef[] {
  const key = stickerKey(ref);
  const next = [ref, ...loadRecent(userId).filter((r) => stickerKey(r) !== key)].slice(
    0,
    RECENT_LIMIT,
  );
  try {
    localStorage.setItem(recentKey(userId), JSON.stringify(next.map(stickerKey)));
  } catch {
    /* sin almacenamiento: simplemente no se recuerdan */
  }
  return next;
}
