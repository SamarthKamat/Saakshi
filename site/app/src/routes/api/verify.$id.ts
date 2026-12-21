import { createFileRoute } from "@tanstack/react-router";
import { handleVerify } from "../../lib/witness.server";

// POST /api/verify/:id  { events }: recompute the chain and compare it with every checkpoint. Nothing is stored.
export const Route = createFileRoute("/api/verify/$id")({
  server: {
    handlers: {
      POST: async ({ request, params }) => handleVerify(request, params.id),
    },
  },
});
