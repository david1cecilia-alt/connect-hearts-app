import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { moodLabel } from "@/lib/couple-data";
import { facesFor, type MemberKey, isFeminine } from "@/lib/members";
import {
  collectionsFor,
  loadRecent,
  stickerKey,
  stickerUrl,
  type StickerCollection,
  type StickerRef,
} from "@/lib/stickers";

type Page =
  | { kind: "recent"; key: "recent"; title: string; stickers: StickerRef[] }
  | ({ kind: "collection" } & StickerCollection);

/**
 * Selector de stickers estilo WhatsApp: una página de 8 por colección,
 * se pasa de una a otra deslizando o con las pestañas de abajo.
 */
export function StickerPicker({
  me,
  partner,
  userId,
  onPick,
}: {
  me: MemberKey;
  partner?: MemberKey | undefined;
  userId: string;
  onPick: (ref: StickerRef) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  // Se lee en el navegador después de montar (evita diferencias con el render del servidor).
  const [recent, setRecent] = useState<StickerRef[]>([]);
  useEffect(() => setRecent(loadRecent(userId)), [userId]);
  // Al aparecer "Recientes" se añade una página delante: volver al principio.
  useEffect(() => {
    scroller.current?.scrollTo({ left: 0 });
    setActive(0);
  }, [recent]);
  const pages = useMemo<Page[]>(() => {
    const list: Page[] = [];
    if (recent.length)
      list.push({ kind: "recent", key: "recent", title: "Recientes", stickers: recent });
    for (const c of collectionsFor(me)) list.push({ kind: "collection", ...c });
    if (partner) for (const c of collectionsFor(partner)) list.push({ kind: "collection", ...c });
    return list;
  }, [me, partner, recent]);

  // Mantener visible la pestaña activa en la barra inferior.
  useEffect(() => {
    tabs.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  function goTo(index: number) {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
    setActive(index);
  }

  return (
    <div className="sticker-picker" role="dialog" aria-label="Stickers">
      <p className="sticker-picker-title">{pages[active]?.title}</p>
      <div
        ref={scroller}
        className="sticker-pages"
        onScroll={(e) => {
          const el = e.currentTarget;
          const index = Math.round(el.scrollLeft / Math.max(el.clientWidth, 1));
          if (index !== active) setActive(index);
        }}
      >
        {pages.map((page, pageIndex) => (
          <div key={page.key} className="sticker-page">
            {page.stickers.map((ref) => {
              // Solo se cargan las imágenes de la página visible y las vecinas.
              const near = Math.abs(pageIndex - active) <= 1;
              const url = near ? stickerUrl(ref) : undefined;
              return url ? (
                <button
                  key={stickerKey(ref)}
                  type="button"
                  className="sticker-cell"
                  onClick={() => onPick(ref)}
                  aria-label={`Enviar sticker: ${moodLabel(ref.mood, isFeminine(ref.member))}`}
                >
                  <img src={url} alt="" decoding="async" />
                </button>
              ) : (
                <span key={stickerKey(ref)} className="sticker-cell" aria-hidden />
              );
            })}
          </div>
        ))}
      </div>
      <div ref={tabs} className="sticker-tabs" role="tablist" aria-label="Colecciones">
        {pages.map((page, index) => {
          const showDivider =
            page.kind === "collection" &&
            index > 0 &&
            pages[index - 1]?.kind === "collection" &&
            (pages[index - 1] as StickerCollection).member !== page.member;
          const cover = page.kind === "collection" ? stickerUrl(page.stickers[0]!) : undefined;
          return (
            <span key={page.key} className="contents">
              {showDivider ? <span className="sticker-tab-divider" aria-hidden /> : null}
              <button
                type="button"
                role="tab"
                data-index={index}
                aria-selected={index === active}
                aria-label={page.title}
                className={cn("sticker-tab", index === active && "sticker-tab-active")}
                onClick={() => goTo(index)}
              >
                {page.kind === "recent" ? (
                  <Clock className="size-4" />
                ) : (
                  <img src={cover} alt="" className="character-face" style={faceStyle(page)} />
                )}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Usa el mismo encuadre de cara que el selector de estados. */
function faceStyle(page: StickerCollection) {
  const crop = facesFor(page.member)?.[page.character];
  const face = crop?.moods?.happy ?? crop;
  if (!face) return undefined;
  return {
    "--face-scale": face.scale,
    "--face-y": `${face.y * 100}%`,
    "--face-x": `${(face.x ?? 0.5) * 100}%`,
  } as React.CSSProperties;
}
