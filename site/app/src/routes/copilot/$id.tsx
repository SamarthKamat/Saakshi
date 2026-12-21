import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "../../site";
import { AfterMount, ScreenShell } from "../../hosted/router-nav";
import { CopilotSession } from "../../ui/screens/CopilotSession";

export const Route = createFileRoute("/copilot/$id")({
  head: ({ params }) =>
    pageHead({
      title: "Site visit in progress: Saakshi",
      description: "A live Saakshi visit: the conversation, the evidence and the exit gate for this job.",
      path: `/copilot/${encodeURIComponent(params.id)}`,
      robots: "noindex, nofollow",
    }),
  component: CopilotSessionPage,
});

function CopilotSessionPage() {
  const { id } = Route.useParams();
  return (
    <AfterMount fallback={<ScreenShell title="Site visit" lede="Opening the visit kept in this browser." />}>
      <CopilotSession key={id} id={id} />
    </AfterMount>
  );
}
