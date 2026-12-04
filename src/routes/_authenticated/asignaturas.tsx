import { createFileRoute } from "@tanstack/react-router";
import { SubjectsPage } from "@/components/Subjects";

export const Route = createFileRoute("/_authenticated/asignaturas")({
  validateSearch: (search: Record<string, unknown>): { examen?: string } =>
    typeof search["examen"] === "string" ? { examen: search["examen"] } : {},
  head: () => ({
    meta: [
      { title: "Asignaturas — Connect Hearts" },
      { name: "description", content: "Asignaturas, notas y medias por cuatrimestre." },
    ],
  }),
  component: SubjectsPage,
});
