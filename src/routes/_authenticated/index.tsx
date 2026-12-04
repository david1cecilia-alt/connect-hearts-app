import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/AppPages";

// No head() here: the home route inherits title/description/og/twitter from
// __root.tsx, and ships no og:image so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Connect Hearts" },
      {
        name: "description",
        content: "Espacio privado para compartir estados, mensajes y planes en pareja.",
      },
      { property: "og:title", content: "Connect Hearts" },
      {
        property: "og:description",
        content: "Espacio privado para compartir estados, mensajes y planes en pareja.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});
