import type { CharacterId, MoodId } from "./couple-data";

const MEMBERS_NAME = import.meta.env.VITE_MEMBER_B_NAME || "Persona B";

// Imágenes de los personajes (WebP 768x768, fondo transparente): <atuendo>-<estado>.webp
// Si existe src/assets/personal/b/ (ignorada por git) se usan esas imágenes;
// si no, las genéricas de src/assets/characters/b/.
const generic = import.meta.glob<string>("/src/assets/characters/b/*.webp", {
  eager: true,
  import: "default",
});
const personal = import.meta.glob<string>("/src/assets/personal/b/*.webp", {
  eager: true,
  import: "default",
});
const fileUrl = (name: string) =>
  personal[`/src/assets/personal/b/${name}`] ?? generic[`/src/assets/characters/b/${name}`];

export type FaceCrop = { scale: number; y: number; x?: number };

const moods: MoodId[] = ["happy", "good", "calm", "tired", "sad", "angry", "sick", "love"];

// Los ids (mimo, luma…) están guardados en la base de datos: no cambiarlos.
// face: zoom, punto vertical (y: 0 arriba, 1 abajo) y horizontal (x, por defecto 0.5)
// para recortar la cara en el selector de estados. "moods" ajusta un estado concreto.
const outfits: {
  id: CharacterId;
  file: string;
  name: string;
  face?: FaceCrop & { moods?: Partial<Record<MoodId, FaceCrop>> };
}[] = [
  { id: "mimo", file: "casual", name: "Casual" },
  { id: "luma", file: "chef", name: "Chef" },
  { id: "pipo", file: "pijama", name: "Pijama" },
  { id: "nube", file: "playa", name: "Playa" },
  { id: "tano", file: "elegante", name: "Elegante" },
  { id: "flora", file: "abrigada", name: "Abrigada" },
];

export const memberBCharacters = outfits.map(({ id, name }) => ({
  id,
  name,
  personality: `${MEMBERS_NAME} · ${name}`,
}));

export const memberBImages = Object.fromEntries(
  outfits.map(({ id, file }) => [
    id,
    Object.fromEntries(
      moods.map((mood) => {
        const url = fileUrl(`${file}-${mood}.webp`);
        if (!url) throw new Error(`Falta la imagen b/${file}-${mood}.webp`);
        return [mood, url];
      }),
    ),
  ]),
) as Record<CharacterId, Record<MoodId, string>>;

export const memberBFaces = Object.fromEntries(
  outfits.filter((o) => o.face).map(({ id, face }) => [id, face]),
) as Partial<Record<CharacterId, FaceCrop & { moods?: Partial<Record<MoodId, FaceCrop>> }>>;
