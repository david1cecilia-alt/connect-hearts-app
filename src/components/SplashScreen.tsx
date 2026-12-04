import { useEffect, useRef, useState } from "react";

// Solo una vez por arranque de la app: si vuelve del segundo plano no se recarga el JS,
// así que este estado sigue en "done" y la animación no se repite. "showing" evita que el
// doble montaje de React en desarrollo (StrictMode) la oculte nada más empezar.
let launchState: "idle" | "showing" | "done" = "idle";

const FADE_MS = 450;
const SPLASH_COLOR = "#e0bd9b";

/** Cambia el color de las barras del sistema (estado y navegación en Android) y devuelve el anterior. */
function setThemeColor(color: string) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) return null;
  const previous = meta.content;
  meta.content = color;
  return previous;
}

/**
 * Animación al abrir la app desde cerrada. Se salta con doble toque (sin ningún aviso en pantalla).
 * En Android intenta sonar; en iPhone va en silencio (iOS no deja sonar sin un toque). Si no se
 * puede reproducir (modo de ahorro de batería), se ve la primera imagen 1,5 s y se entra.
 * Mientras dura, las barras del sistema toman el color del vídeo para que ocupe toda la pantalla.
 */
type Variant = { src: string; poster: string; contain: boolean };

/**
 * Qué vídeo encaja con la pantalla:
 * - apaisada (ordenador, tablet en horizontal): el horizontal, a pantalla completa;
 * - alargada (móvil en vertical): el vertical, a pantalla completa;
 * - casi cuadrada (tablet en vertical): el vertical entero y, detrás, una copia desenfocada.
 */
function pickVariant(): Variant {
  const ratio = window.innerWidth / window.innerHeight;
  if (ratio >= 1)
    return { src: "/splash-wide.mp4", poster: "/splash-wide-poster.webp", contain: false };
  return { src: "/splash.mp4", poster: "/splash-poster.webp", contain: ratio > 0.68 };
}

export function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [variant, setVariant] = useState<Variant | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const backdrop = useRef<HTMLVideoElement>(null);
  const lastTap = useRef(0);
  const leavingRef = useRef(false);
  const previousTheme = useRef<string | null>(null);

  function close() {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    window.setTimeout(() => {
      launchState = "done";
      setVisible(false);
      if (previousTheme.current) setThemeColor(previousTheme.current);
    }, FADE_MS);
  }

  // 1) Al arrancar: decidir si se muestra y qué vídeo toca.
  useEffect(() => {
    if (launchState === "done") {
      setVisible(false);
      return;
    }
    if (launchState === "idle") previousTheme.current = setThemeColor(SPLASH_COLOR);
    launchState = "showing";
    setVariant(pickVariant());
  }, []);

  // 2) Con el vídeo ya en pantalla: reproducirlo.
  useEffect(() => {
    const el = video.current;
    if (!variant || !el) return;

    // En iPhone y iPad nunca deja sonar sin un toque: se reproduce en silencio desde el principio
    // (es lo único que iOS deja arrancar solo). En el resto se intenta con sonido.
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const playMuted = () => {
      el.muted = true;
      el.setAttribute("muted", "");
      return el.play();
    };
    const start = ios ? playMuted() : el.play().catch(() => playMuted());
    start
      .then(() => {
        void backdrop.current?.play().catch(() => undefined);
      })
      .catch(() => {
        // Sin vídeo (por ejemplo, en modo de ahorro de batería): se deja la primera imagen
        // un momento y se entra en la app.
        window.setTimeout(close, 1500);
      });

    // Las barras del sistema siguen el color de la parte de arriba del vídeo (beis y luego rosa).
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const sampler = window.setInterval(() => {
      if (!ctx || el.readyState < 2 || leavingRef.current) return;
      try {
        ctx.drawImage(el, 0, 0, el.videoWidth, Math.max(1, el.videoHeight * 0.03), 0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        setThemeColor(`rgb(${r}, ${g}, ${b})`);
      } catch {
        // Si el navegador no deja leer el vídeo, se queda el color fijo.
      }
    }, 200);

    // Por si el vídeo no llega a terminar (red lenta, se queda parado…).
    const safety = window.setTimeout(close, 10000);
    return () => {
      window.clearTimeout(safety);
      window.clearInterval(sampler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant]);

  if (!visible) return null;
  return (
    <div
      className="splash-screen"
      data-leaving={leaving || undefined}
      onPointerUp={() => {
        // Doble toque: dos toques en menos de 350 ms. Un toque suelto no hace nada.
        const now = Date.now();
        if (now - lastTap.current < 350) close();
        lastTap.current = now;
      }}
      role="presentation"
    >
      {variant?.contain ? (
        <video
          ref={backdrop}
          className="splash-backdrop"
          src={variant.src}
          muted
          playsInline
          autoPlay
          aria-hidden
        />
      ) : null}
      {variant ? (
        <video
          ref={video}
          className="splash-main"
          data-contain={variant.contain || undefined}
          src={variant.src}
          poster={variant.poster}
          playsInline
          preload="auto"
          onEnded={close}
          aria-label="Animación de bienvenida de Connect Hearts"
        />
      ) : null}
    </div>
  );
}
