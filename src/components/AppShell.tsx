import { Link, useRouterState } from "@tanstack/react-router";
import {
  CalendarClock,
  CalendarDays,
  Heart,
  Home,
  MessageCircle,
  RefreshCw,
  Settings,
  WifiOff,
} from "lucide-react";
import type { ReactNode } from "react";
import logo from "@/assets/logo.webp";
import { cn } from "@/lib/utils";
import { useCouple } from "@/lib/couple-store";
import { stopAlarm } from "@/lib/alert-sound";
import { run } from "@/lib/errors";

const items = [
  { to: "/", label: "Inicio", icon: Home },
  { to: "/horario", label: "Horario", icon: CalendarClock },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/chat", label: "Chat", icon: MessageCircle },
  { to: "/ajustes", label: "Ajustes", icon: Settings },
] as const;

export function AppShell({
  children,
  title,
  eyebrow,
}: {
  children: ReactNode;
  title?: string;
  eyebrow?: string;
}) {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const { profile, partner, couple, unreadMessages, error, refresh, alerts, user, markAlertsRead } =
    useCouple();
  // Aviso sin ver: se muestra en todas las pantallas hasta pulsar "Lo he visto".
  const incomingAlert = alerts.find((alert) => alert.recipient_id === user?.id && !alert.read_at);
  return (
    <div className="min-h-screen text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card px-5 py-7 lg:flex">
        <Brand />
        <nav className="mt-12 space-y-2">
          {items.map(({ to, label, icon: Icon }) => {
            const badge = to === "/chat" ? unreadMessages : 0;
            return (
              <Link key={to} to={to} className={cn("nav-desktop", path === to && "nav-active")}>
                <Icon className="size-5" />
                <span>{label}</span>
                {badge ? <span className="nav-badge">{badge}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-3xl bg-secondary p-4 text-sm text-muted-foreground">
          <Heart className="mb-2 size-5 text-primary" fill="currentColor" />
          Espacio privado de
          <br />
          <strong className="text-foreground">
            {profile?.display_name ?? "Tú"} &amp; {partner?.display_name ?? "tu pareja"}
          </strong>
          {!partner && couple ? (
            <small className="mt-2 block">Código {couple.invite_code}</small>
          ) : null}
        </div>
      </aside>
      <div className="lg:pl-64">
        <main className="mx-auto min-h-screen max-w-6xl px-4 pb-28 pt-5 sm:px-7 lg:px-10 lg:pb-10 lg:pt-8">
          <div className="mb-6 lg:hidden">
            <Brand />
          </div>
          {incomingAlert ? (
            <div role="alert" className="alert-banner mb-4">
              <Heart className="alert-banner-heart size-6 shrink-0" fill="currentColor" />
              <p className="min-w-0 flex-1 font-bold">
                {partner?.display_name ?? "Tu pareja"} necesita que estés a su lado.
              </p>
              <button
                type="button"
                className="alert-banner-button"
                onClick={() => {
                  // Se para al instante, sin esperar a la base de datos.
                  stopAlarm();
                  run(markAlertsRead(), "No se pudo marcar como visto. Inténtalo otra vez.");
                }}
              >
                Lo he visto
              </button>
            </div>
          ) : null}
          {error ? (
            // Fallo al recargar en segundo plano: se sigue viendo lo último que se cargó.
            <div
              role="alert"
              className="mb-4 flex items-center gap-3 rounded-3xl bg-secondary px-4 py-3 text-sm text-secondary-foreground"
            >
              <WifiOff className="size-5 shrink-0" />
              <p className="min-w-0 flex-1 font-bold">{error}</p>
              <button
                type="button"
                className="flex shrink-0 items-center gap-1.5 font-bold text-primary"
                onClick={() => void refresh()}
              >
                <RefreshCw className="size-4" />
                Reintentar
              </button>
            </div>
          ) : null}
          {title ? (
            <header className="mb-6">
              <p className="text-xs font-extrabold uppercase text-primary">{eyebrow}</p>
              <h1 className="mt-1 font-display text-3xl font-bold">{title}</h1>
            </header>
          ) : null}
          {children}
        </main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-lg lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {items.map(({ to, label, icon: Icon }) => {
            const badge = to === "/chat" ? unreadMessages : 0;
            return (
              <Link key={to} to={to} className={cn("nav-mobile", path === to && "text-primary")}>
                <span className="relative">
                  <Icon className="size-5" fill={path === to ? "currentColor" : "none"} />
                  {badge ? <span className="nav-mobile-badge">{badge}</span> : null}
                </span>
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3">
      <img src={logo} alt="" className="brand-logo" width={160} height={160} />
      <strong className="font-display text-lg leading-none">Connect Hearts</strong>
    </Link>
  );
}
