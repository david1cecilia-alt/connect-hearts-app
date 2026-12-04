import type React from "react";
import type { CharacterId, MoodId } from "@/lib/couple-data";
import { cn } from "@/lib/utils";
import { useCouple } from "@/lib/couple-store";
import { facesFor, imagesFor, memberFromEmail, memberName, partnerOf } from "@/lib/members";

const accents: Record<CharacterId, string> = {
  mimo: "character-mimo",
  luma: "character-luma",
  pipo: "character-pipo",
  nube: "character-nube",
  tano: "character-tano",
  flora: "character-flora",
};

export function Character({
  id,
  mood,
  size = "lg",
  animated = true,
  ownerId,
  face = false,
}: {
  id: CharacterId;
  mood: MoodId;
  size?: "sm" | "md" | "lg" | "xl";
  animated?: boolean;
  ownerId?: string;
  /** Recorta la imagen para mostrar solo la cara (selector de estado). */
  face?: boolean;
}) {
  const { user, profile, partner } = useCouple();
  const me = memberFromEmail(user?.email);
  const owner = !ownerId
    ? undefined
    : ownerId === profile?.id
      ? me
      : ownerId === partner?.id
        ? partnerOf(me)
        : undefined;
  const personalImage = imagesFor(owner)?.[id]?.[mood];
  const faceBase = face ? facesFor(owner)?.[id] : undefined;
  const faceCrop = faceBase?.moods?.[mood] ?? faceBase;
  if (personalImage) {
    return (
      <div className={cn("character-wrap", `character-${size}`, animated && "character-float")}>
        <img
          src={personalImage}
          alt={`${memberName(owner)}, estado ${mood}`}
          className={cn("h-full w-full", face ? "character-face" : "object-contain")}
          style={
            faceCrop
              ? ({
                  "--face-scale": faceCrop.scale,
                  "--face-y": `${faceCrop.y * 100}%`,
                  "--face-x": `${(faceCrop.x ?? 0.5) * 100}%`,
                } as React.CSSProperties)
              : undefined
          }
          width={768}
          height={768}
          decoding="async"
        />
      </div>
    );
  }
  return (
    <div
      className={cn("character-wrap", `character-${size}`, animated && "character-float")}
      aria-label={`Personaje ${id}, estado ${mood}`}
    >
      <div className={cn("character-body", accents[id], `mood-${mood}`)}>
        <span className="character-ear ear-left" />
        <span className="character-ear ear-right" />
        <span className="character-detail" />
        <span className="character-eye eye-left" />
        <span className="character-eye eye-right" />
        <span className="character-mouth" />
        <span className="character-cheek cheek-left" />
        <span className="character-cheek cheek-right" />
        <span className="character-prop" />
      </div>
    </div>
  );
}
