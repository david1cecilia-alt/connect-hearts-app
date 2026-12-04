import { createFileRoute } from "@tanstack/react-router";
import { SummaryPage } from "@/components/Summary";

type Search = { periodo?: string; desde?: string };

export const Route = createFileRoute("/_authenticated/resumen")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const out: Search = {};
    if (typeof search["periodo"] === "string") out.periodo = search["periodo"];
    if (typeof search["desde"] === "string") out.desde = search["desde"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "Resumen — Connect Hearts" },
      {
        name: "description",
        content: "Tu pila de libros: horas de estudio de la semana o del mes.",
      },
    ],
  }),
  component: SummaryRoute,
});

function SummaryRoute() {
  const search = Route.useSearch();
  return <SummaryPage periodo={search.periodo} desde={search.desde} />;
}
