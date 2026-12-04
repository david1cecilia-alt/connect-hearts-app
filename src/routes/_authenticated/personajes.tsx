import { createFileRoute } from "@tanstack/react-router";
import { CharacterPage } from "@/components/AppPages";
export const Route = createFileRoute("/_authenticated/personajes")({
  head: () => ({
    meta: [
      { title: "Elige personaje — Connect Hearts" },
      {
        name: "description",
        content: "Elige uno de los seis personajes originales de Connect Hearts.",
      },
      { property: "og:title", content: "Elige personaje — Connect Hearts" },
      {
        property: "og:description",
        content: "Elige uno de los seis personajes originales de Connect Hearts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CharacterPage,
});
