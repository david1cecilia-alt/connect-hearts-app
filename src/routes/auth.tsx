import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/AuthPage";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Acceso privado — Connect Hearts" },
      { name: "description", content: "Inicia sesión o crea tu cuenta privada de Connect Hearts." },
      { property: "og:title", content: "Acceso privado — Connect Hearts" },
      {
        property: "og:description",
        content: "Inicia sesión o crea tu cuenta privada de Connect Hearts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});
