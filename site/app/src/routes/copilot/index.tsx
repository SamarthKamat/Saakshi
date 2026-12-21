import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "../../site";
import { AfterMount, ScreenShell, useQuery } from "../../hosted/router-nav";
import { CopilotStart } from "../../ui/screens/CopilotStart";

export const Route = createFileRoute("/copilot/")({
  head: () =>
    pageHead({
      title: "Start a site visit with the Saakshi copilot",
      description:
        "Pick a job, speak in Hindi, English or both, and photograph the meter. Saakshi checks every spoken value against a photo before the job can close.",
      path: "/copilot",
    }),
  component: CopilotStartPage,
});

function CopilotStartPage() {
  const query = useQuery();
  return (
    <AfterMount fallback={<ScreenShell title="Start a site visit" lede="The copilot walks you through the job, listens in Hindi, English or both, reads photos on the phone and will not let you leave with a fact nobody can vouch for." />}>
      <CopilotStart query={query} />
    </AfterMount>
  );
}
