import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const requestSchema = z.object({
  email: z.string().trim().email().max(160),
  origin: z.string().url().max(300),
});

// Solo se aceptan orígenes exactos: localhost y SITE_URL (la URL de producción,
// p. ej. https://tu-app.vercel.app). Aceptar comodines como *.vercel.app
// permitiría que otra web recibiera el enlace de invitación.
function safeRedirectOrigin(value: string) {
  const url = new URL(value);
  const isLocal = url.protocol === "http:" && url.hostname === "localhost";
  const siteUrl = process.env["SITE_URL"];
  const isSite = Boolean(siteUrl) && url.origin === new URL(siteUrl as string).origin;
  if (!isLocal && !isSite) throw new Error("Origen de acceso no permitido.");
  return url.origin;
}

export const requestPrivateAccess = createServerFn({ method: "POST" })
  .inputValidator((input) => requestSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    const origin = safeRedirectOrigin(data.origin);
    const { data: claims, error: allowedError } = await supabaseAdmin.rpc(
      "claim_private_invitation",
      { _email: email },
    );
    const allowed = claims?.[0];

    if (allowedError) throw new Error("No se pudo comprobar el acceso.");
    if (!allowed) {
      return {
        ok: false,
        message: "Este correo no está autorizado o ya se envió una invitación recientemente.",
      };
    }

    const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: allowed.display_name },
      redirectTo: `${origin}/reset-password?type=invite`,
    });

    if (error) {
      const alreadyRegistered = /already|registered|exists/i.test(error.message);
      if (alreadyRegistered) {
        return { ok: true, message: "La cuenta ya existe. Puedes iniciar sesión." };
      }
      throw new Error("No se pudo enviar la invitación. Inténtalo de nuevo más tarde.");
    }

    return { ok: true, message: "Te hemos enviado un enlace privado para activar tu cuenta." };
  });
