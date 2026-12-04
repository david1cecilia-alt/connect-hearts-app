import { createFileRoute } from "@tanstack/react-router";
import { SchedulePage } from "@/components/Schedule";
export const Route = createFileRoute("/_authenticated/horario")({
  head: () => ({
    meta: [
      { title: "Mi horario — Connect Hearts" },
      { name: "description", content: "Organizador personal de estudio, exámenes y planes." },
    ],
  }),
  component: SchedulePage,
});
