import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "../site";
import { Results } from "../ui/screens/Results";

export const Route = createFileRoute("/results")({
  head: () =>
    pageHead({
      title: "Results: how the Saakshi field copilot was tested",
      description:
        "Unseen Hinglish speech, 26 planted field faults, degraded photos and street noise: every number behind the Saakshi copilot, with how it was measured and its limits.",
      path: "/results",
    }),
  component: Results,
});
