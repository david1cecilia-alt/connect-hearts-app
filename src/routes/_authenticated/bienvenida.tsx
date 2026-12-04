import { createFileRoute } from "@tanstack/react-router";
import { WelcomePage } from "@/components/AppPages";
export const Route = createFileRoute("/_authenticated/bienvenida")({
  head: () => ({
    meta: [
      { title: "Empieza — Connect Hearts" },
      { name: "description", content: "Crea o únete a nuestro espacio privado de pareja." },
      { property: "og:title", content: "Empieza — Connect Hearts" },
      { property: "og:description", content: "Crea o únete a nuestro espacio privado de pareja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WelcomePage,
});
