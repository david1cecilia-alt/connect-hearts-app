import { useEffect, useState, type FormEvent } from "react";
import juntosImage from "@/assets/juntos.webp";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { requestPrivateAccess } from "@/lib/access.functions";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { friendlyError } from "@/lib/errors";

export function AuthPage() {
  const navigate = useNavigate();
  const requestAccess = useServerFn(requestPrivateAccess);
  const [mode, setMode] = useState<"signin" | "invite" | "forgot">("signin");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/" });
    });
  }, [navigate]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setMessage("Revisa tu correo para crear una contraseña nueva.");
      } else if (mode === "invite") {
        const result = await requestAccess({ data: { email, origin: window.location.origin } });
        setMessage(result.message);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/" });
      }
    } catch (error) {
      setMessage(friendlyError(error, "No se pudo completar el acceso."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <main className="w-full max-w-4xl overflow-hidden rounded-[2rem] bg-card shadow-soft md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="welcome-art">
          <img
            src={juntosImage}
            alt="Dos personajes abrazados"
            className="mx-auto h-auto w-full max-w-xs object-contain"
            width={1024}
            height={1024}
          />
          <h1 className="mt-5 font-display text-4xl font-bold">Connect Hearts</h1>
          <p className="mt-3 max-w-sm text-foreground/70">
            Nuestro espacio privado, sincronizado estemos donde estemos.
          </p>
        </section>
        <section className="p-6 sm:p-10">
          <p className="eyebrow">Una app para nosotros</p>
          <h2 className="mt-2 font-display text-3xl font-bold">
            {mode === "invite"
              ? "Activar cuenta"
              : mode === "forgot"
                ? "Recuperar contraseña"
                : "Para estar conectados"}
          </h2>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Correo" name="email" type="email" placeholder="tu@correo.com" required />
            {mode === "signin" ? (
              <Field label="Contraseña" name="password" type="password" required />
            ) : null}
            <Button className="h-12 w-full" disabled={busy}>
              {busy
                ? "Un momento…"
                : mode === "invite"
                  ? "Enviar invitación"
                  : mode === "forgot"
                    ? "Enviar enlace"
                    : "Iniciar sesión"}
            </Button>
          </form>
          {message ? <p className="mt-4 rounded-xl bg-secondary p-3 text-sm">{message}</p> : null}
          <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
            {mode !== "signin" ? (
              <button
                type="button"
                className="font-bold text-primary"
                onClick={() => setMode("signin")}
              >
                Iniciar sesión
              </button>
            ) : null}
            {mode !== "invite" ? (
              <button
                type="button"
                className="font-bold text-primary"
                onClick={() => setMode("invite")}
              >
                Activar cuenta autorizada
              </button>
            ) : null}
            {mode === "signin" ? (
              <button
                type="button"
                className="text-muted-foreground"
                onClick={() => setMode("forgot")}
              >
                Olvidé mi contraseña
              </button>
            ) : null}
          </div>
          <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4" />
            Acceso limitado a las dos cuentas autorizadas.
          </p>
        </section>
      </main>
    </div>
  );
}

function Field({
  label,
  name,
  ...props
}: { label: string; name: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...props} />
    </div>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !window.location.hash.includes("type=recovery") &&
      !window.location.search.includes("type=recovery") &&
      !window.location.hash.includes("type=invite") &&
      !window.location.search.includes("type=invite")
    ) {
      setMessage("Este enlace de recuperación no es válido o ha caducado.");
      return;
    }
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) setMessage(friendlyError(error, "No se pudo guardar la contraseña."));
    else navigate({ to: "/" });
  }
  return (
    <div className="grid min-h-screen place-items-center p-4">
      <main className="surface-card w-full max-w-md">
        <p className="eyebrow">Connect Hearts</p>
        <h1 className="mt-2 font-display text-3xl font-bold">Nueva contraseña</h1>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <Field label="Nueva contraseña" name="password" type="password" minLength={8} required />
          <Button className="w-full">Guardar contraseña</Button>
        </form>
        {message ? <p className="mt-4 text-sm text-destructive">{message}</p> : null}
      </main>
    </div>
  );
}
