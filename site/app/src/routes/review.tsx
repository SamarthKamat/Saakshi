import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "../site";
import { AfterMount, ScreenShell, useQuery } from "../hosted/router-nav";
import { Review } from "../ui/screens/Review";

export const Route = createFileRoute("/review")({
  head: () =>
    pageHead({
      title: "Review queue: Saakshi visits waiting for a decision",
      description:
        "The junior engineer's queue: closed visits with open escalations, conflicts between what was said and what the photos show, and one tap to accept, reject or send a revisit.",
      path: "/review",
    }),
  component: ReviewPage,
});

function ReviewPage() {
  const query = useQuery();
  return (
    <AfterMount fallback={<ScreenShell title="Review queue" lede="Visits that need a person to decide, with both witnesses side by side." />}>
      <Review query={query} />
    </AfterMount>
  );
}
