import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "../../site";
import { AfterMount, ScreenShell } from "../../hosted/router-nav";
import { DossierScreen } from "../../ui/screens/Dossier";

export const Route = createFileRoute("/dossier/$id")({
  head: ({ params }) =>
    pageHead({
      title: "Review dossier: Saakshi",
      description: "Every value with its witnesses, every photo with its hash, and a hash chain that shows whether anything changed later.",
      path: `/dossier/${encodeURIComponent(params.id)}`,
      robots: "noindex, nofollow",
    }),
  component: DossierPage,
});

function DossierPage() {
  const { id } = Route.useParams();
  return (
    <AfterMount fallback={<ScreenShell title="Review dossier" lede="Building the dossier from the visit kept in this browser." />}>
      <DossierScreen key={id} id={id} />
    </AfterMount>
  );
}
