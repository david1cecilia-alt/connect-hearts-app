import { useEffect, useMemo, useRef, useState } from "react";
import estante from "@/assets/libros/estante.webp";
import libro1 from "@/assets/libros/libro-1.webp";
import libro2 from "@/assets/libros/libro-2.webp";
import libro3 from "@/assets/libros/libro-3.webp";
import libro4 from "@/assets/libros/libro-4.webp";
import libro5 from "@/assets/libros/libro-5.webp";
import libro6 from "@/assets/libros/libro-6.webp";
import libro7 from "@/assets/libros/libro-7.webp";
import libro8 from "@/assets/libros/libro-8.webp";
import { playBookSound, playSummaryChord } from "@/lib/app-sounds";

// Libros de lado (alto / ancho de la imagen) y cuánto de su alto ocupa al apilarse
// (la tapa de arriba queda debajo del siguiente; el del marcapáginas cuelga un poco).
const BOOKS = [
  { src: libro1, ratio: 0.333, step: 0.84 },
  { src: libro2, ratio: 0.417, step: 0.7 },
  { src: libro3, ratio: 0.343, step: 0.84 },
  { src: libro4, ratio: 0.39, step: 0.84 },
  { src: libro5, ratio: 0.356, step: 0.84 },
  { src: libro6, ratio: 0.35, step: 0.84 },
  { src: libro7, ratio: 0.375, step: 0.84 },
  { src: libro8, ratio: 0.413, step: 0.8 },
];

const SCENE_HEIGHT = 360;
const FLOOR = 26;
const TOP_MARGIN = 64;

export type Pile = { hours: number; goal: number | null; label?: string };

function seeded(n: number) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

/** Orden de libros fijo para cada pila (no se repite el mismo dos veces seguidas). */
function bookOrder(count: number, salt: number) {
  const out: number[] = [];
  let prev = -1;
  for (let i = 0; i < count; i++) {
    let k = Math.floor(seeded(i + 11 + salt * 97) * BOOKS.length);
    if (k === prev) k = (k + 1) % BOOKS.length;
    out.push(k);
    prev = k;
  }
  return out;
}

/**
 * Pila(s) de libros que caen uno a uno (un libro por hora de estudio), con la línea del objetivo.
 * La cámara sube siguiendo la pila y al terminar se aleja para verla entera.
 */
export function BookScene({
  piles,
  character,
  onDone,
  replayKey,
}: {
  piles: Pile[];
  /** Personaje en el suelo: imagen y si debe "saltar" (al terminar). */
  character?: { src: string; alt: string } | null;
  onDone?: () => void;
  replayKey?: unknown;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [shown, setShown] = useState(0);
  const [camera, setCamera] = useState({ y: 0, scale: 1, ms: 0 });
  const [goalScale, setGoalScale] = useState(1);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  const single = piles.length === 1;
  const bookWidth = single ? 110 : Math.max(38, Math.min(72, (width * 0.66) / piles.length - 10));
  const goal = piles.find((pile) => pile.goal)?.goal ?? null;

  // Posición de cada libro (pila, altura) en el orden en que caen.
  const layout = useMemo(() => {
    const books: Array<{ pile: number; k: number; bottom: number; top: number; i: number }> = [];
    const tops: number[] = [];
    let goalY = 0;
    piles.forEach((pile, p) => {
      const count = Math.max(pile.hours, goal ?? 0);
      const order = bookOrder(count, p);
      let y = 0;
      order.forEach((k, i) => {
        const book = BOOKS[k]!;
        const h = bookWidth * book.ratio * book.step;
        if (i < pile.hours) books.push({ pile: p, k, bottom: y, top: y + h, i });
        y += h;
        if (goal && i + 1 === goal) goalY = Math.max(goalY, y);
      });
      tops.push(books.filter((b) => b.pile === p).at(-1)?.top ?? 0);
    });
    return { books, goalY, tallest: Math.max(0, ...tops) };
  }, [piles, bookWidth, goal]);

  useEffect(() => {
    setShown(0);
    setCamera({ y: 0, scale: 1, ms: 0 });
    setGoalScale(1);
    const timers: number[] = [];
    const world = SCENE_HEIGHT - FLOOR;
    let t = 350;
    layout.books.forEach((book, index) => {
      const interval = Math.max(55, 280 - index * 14);
      t += interval;
      timers.push(
        window.setTimeout(() => {
          setShown(index + 1);
          playBookSound(index / Math.max(layout.books.length, 1));
          // La cámara se adelanta un par de libros para ver dónde cae el siguiente.
          const ahead = layout.books[Math.min(index + 2, layout.books.length - 1)]!;
          const target = Math.max(book.top, ahead.pile === book.pile ? ahead.top : book.top) + 20;
          setCamera({
            y: Math.max(0, target - (world - TOP_MARGIN)),
            scale: 1,
            ms: Math.max(interval, 160),
          });
        }, t),
      );
    });
    timers.push(
      window.setTimeout(() => {
        const total = Math.max(layout.tallest + 30, layout.goalY + 30) + TOP_MARGIN;
        const scale = Math.min(1, world / total);
        setCamera({ y: 0, scale, ms: 900 });
        setGoalScale(1 / scale);
        const reached = piles.every((pile) => !pile.goal || pile.hours >= pile.goal);
        playSummaryChord(reached);
        onDoneRef.current?.();
      }, t + 650),
    );
    return () => timers.forEach(window.clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, replayKey]);

  const pileX = (p: number) => (single ? 62 : 32 + (p + 0.5) * (62 / piles.length));
  const shownPerPile = piles.map(
    (_, p) => layout.books.slice(0, shown).filter((b) => b.pile === p).length,
  );

  return (
    <div className="book-scene" ref={scene} style={{ height: SCENE_HEIGHT }}>
      <div className="book-count">
        <span>{shownPerPile.reduce((a, b) => a + b, 0)}</span> <small>h</small>
      </div>
      <div
        className="book-world"
        style={{
          transform: camera.scale < 1 ? `scale(${camera.scale})` : `translateY(${camera.y}px)`,
          transition: camera.ms
            ? `transform ${camera.ms}ms ${camera.ms > 400 ? "cubic-bezier(.45,0,.2,1)" : "linear"}`
            : "none",
          transformOrigin: `${single ? 62 : 62}% 100%`,
        }}
      >
        {goal ? (
          <div className="book-goal" style={{ bottom: layout.goalY }}>
            <span
              style={{
                transform: `scale(${goalScale})`,
                transition: "transform 900ms cubic-bezier(.45,0,.2,1)",
              }}
            >
              Objetivo {goal} h{single ? "" : "/sem."}
            </span>
          </div>
        ) : null}
        {layout.books.slice(0, shown).map((book) => {
          const def = BOOKS[book.k]!;
          const salt = book.i + book.pile * 31;
          return (
            <img
              key={`${book.pile}-${book.i}`}
              src={def.src}
              alt=""
              className="book-item"
              width={bookWidth}
              height={Math.round(bookWidth * def.ratio)}
              style={
                {
                  left: `${pileX(book.pile)}%`,
                  bottom: book.bottom,
                  width: bookWidth,
                  zIndex: book.i,
                  "--dx": `${((seeded(salt + 7) - 0.5) * bookWidth * 0.22).toFixed(1)}px`,
                  "--rot": `${((seeded(salt + 3) - 0.5) * 3).toFixed(1)}deg`,
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>
      <img src={estante} alt="" className="book-shelf" />
      {!single
        ? piles.map((pile, p) => (
            <span key={p} className="book-pile-label" style={{ left: `${pileX(p)}%` }}>
              {pile.label}
            </span>
          ))
        : null}

      {character ? (
        <div className="book-character">
          <img key={character.src} src={character.src} alt={character.alt} />
        </div>
      ) : null}
    </div>
  );
}
