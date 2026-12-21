import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "../../site";
import { AfterMount, ScreenShell } from "../../hosted/router-nav";
import { DemoPlayer } from "../../ui/screens/DemoPlayer";

export const Route = createFileRoute("/demo/")({
  head: () =>
    pageHead({
      title: "Stress test: watch Saakshi catch a bad site visit",
      description:
        "A scripted smart meter visit with a misread reading, a blurred and a reused photo, a request to certify safety and a missing signature, run live through the real engine.",
      path: "/demo",
    }),
  component: DemoPage,
});

function DemoPage() {
  return (
    <AfterMount fallback={<ScreenShell title="Stress test" lede="Scripted worker input, real engine, real photos read on this device. Nothing is pre-rendered." />}>
      <DemoPlayer />
    </AfterMount>
  );
}
