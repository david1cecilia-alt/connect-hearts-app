import { createFileRoute } from "@tanstack/react-router";
import { ResetPasswordPage } from "@/components/AuthPage";
export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Nueva contraseña — Connect Hearts" },
      {
        name: "description",
        content: "Crea una nueva contraseña para tu cuenta de Connect Hearts.",
      },
      { property: "og:title", content: "Nueva contraseña — Connect Hearts" },
      {
        property: "og:description",
        content: "Crea una nueva contraseña para tu cuenta de Connect Hearts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});
