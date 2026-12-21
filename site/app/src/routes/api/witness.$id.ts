import { createFileRoute } from "@tanstack/react-router";
import { handleWitness } from "../../lib/witness.server";

// POST /api/witness/:id  { n, head, packId, source, job, photos }: keep a checkpoint of the visit's chain.
export const Route = createFileRoute("/api/witness/$id")({
  server: {
    handlers: {
      POST: async ({ request, params }) => handleWitness(request, params.id),
    },
  },
});
