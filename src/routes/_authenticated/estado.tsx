import { createFileRoute } from "@tanstack/react-router";
import { MoodPage } from "@/components/AppPages";
export const Route = createFileRoute("/_authenticated/estado")({
  head: () => ({
    meta: [
      { title: "Cambiar estado — Connect Hearts" },
      { name: "description", content: "Comparte visualmente cómo te sientes con tu pareja." },
      { property: "og:title", content: "Cambiar estado — Connect Hearts" },
      {
        property: "og:description",
        content: "Comparte visualmente cómo te sientes con tu pareja.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MoodPage,
});
