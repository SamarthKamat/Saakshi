import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "../site";
import { AfterMount, ScreenShell } from "../hosted/router-nav";
import { Studio } from "../ui/screens/Studio";

export const Route = createFileRoute("/studio")({
  head: () =>
    pageHead({
      title: "Studio: edit a Saakshi task pack",
      description:
        "Steps, fields, rules and who decides what live in a task pack, a JSON file an operations team can edit and try at once in the Saakshi copilot.",
      path: "/studio",
    }),
  component: StudioPage,
});

function StudioPage() {
  return (
    <AfterMount fallback={<ScreenShell title="Task pack studio" lede="Steps, fields, rules and escalations for a job type, in one file an operations team can edit and try at once." />}>
      <Studio />
    </AfterMount>
  );
}
