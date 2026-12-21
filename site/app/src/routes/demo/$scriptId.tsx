import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "../../site";
import { AfterMount, ScreenShell } from "../../hosted/router-nav";
import { DemoPlayer } from "../../ui/screens/DemoPlayer";

export const Route = createFileRoute("/demo/$scriptId")({
  head: ({ params }) =>
    pageHead({
      title: "Stress test run: Saakshi",
      description: "A scripted Saakshi visit running live through the real engine, with real photos read in the browser.",
      path: `/demo/${encodeURIComponent(params.scriptId)}`,
    }),
  component: DemoRunPage,
});

function DemoRunPage() {
  const { scriptId } = Route.useParams();
  return (
    <AfterMount fallback={<ScreenShell title="Stress test" lede="Scripted worker input, real engine, real photos read on this device. Nothing is pre-rendered." />}>
      <DemoPlayer key={scriptId} scriptId={scriptId} />
    </AfterMount>
  );
}
