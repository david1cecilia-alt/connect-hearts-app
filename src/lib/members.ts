import { characters } from "./couple-data";
import { memberACharacters, memberAFaces, memberAImages } from "./member-a-characters";
import { memberBCharacters, memberBFaces, memberBImages } from "./member-b-characters";

// Los dos miembros de la app. Los correos y nombres salen de variables de entorno
// (ver .env.example), así no hay datos personales en el código.
// El acceso real lo controla la tabla public.authorized_members en Supabase;
// esto solo decide qué personajes ve cada uno y si los estados van en femenino.
const env = import.meta.env;
const clean = (v?: string) => (v ?? "").trim().toLowerCase();

export const MEMBERS = {
  a: {
    email: clean(env.VITE_MEMBER_A_EMAIL),
    name: env.VITE_MEMBER_A_NAME || "Persona A",
    feminine: env.VITE_MEMBER_A_FEMININE === "true",
  },
  b: {
    email: clean(env.VITE_MEMBER_B_EMAIL),
    name: env.VITE_MEMBER_B_NAME || "Persona B",
    feminine: env.VITE_MEMBER_B_FEMININE === "true",
  },
} as const;

export type MemberKey = keyof typeof MEMBERS;

export function isMemberKey(value: string): value is MemberKey {
  return value === "a" || value === "b";
}

export function memberFromEmail(email?: string | null): MemberKey | undefined {
  const normalized = clean(email ?? undefined);
  if (!normalized) return undefined;
  if (normalized === MEMBERS.a.email) return "a";
  if (normalized === MEMBERS.b.email) return "b";
  return undefined;
}

export function memberName(member?: MemberKey) {
  return member ? MEMBERS[member].name : "";
}

export function isFeminine(member?: MemberKey) {
  return member ? MEMBERS[member].feminine : false;
}

export function partnerOf(member?: MemberKey): MemberKey | undefined {
  if (member === "a") return "b";
  if (member === "b") return "a";
  return undefined;
}

export function charactersFor(member?: MemberKey) {
  if (member === "a") return memberACharacters;
  if (member === "b") return memberBCharacters;
  return characters;
}

export function imagesFor(member?: MemberKey) {
  if (member === "a") return memberAImages;
  if (member === "b") return memberBImages;
  return undefined;
}

export function facesFor(member?: MemberKey) {
  if (member === "a") return memberAFaces;
  if (member === "b") return memberBFaces;
  return undefined;
}
