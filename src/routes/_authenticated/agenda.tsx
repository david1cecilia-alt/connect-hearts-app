import { createFileRoute } from "@tanstack/react-router";
import { AgendaPage } from "@/components/AppPages";
export const Route = createFileRoute("/_authenticated/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda compartida — Connect Hearts" },
      { name: "description", content: "Planes y eventos privados de la pareja." },
      { property: "og:title", content: "Agenda compartida — Connect Hearts" },
      { property: "og:description", content: "Planes y eventos privados de la pareja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AgendaPage,
});
