import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/AppPages";
export const Route = createFileRoute("/_authenticated/ajustes")({
  head: () => ({
    meta: [
      { title: "Configuración — Connect Hearts" },
      { name: "description", content: "Perfil, personaje y preferencias de Connect Hearts." },
      { property: "og:title", content: "Configuración — Connect Hearts" },
      {
        property: "og:description",
        content: "Perfil, personaje y preferencias de Connect Hearts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SettingsPage,
});
