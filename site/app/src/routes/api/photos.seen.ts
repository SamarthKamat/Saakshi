import { createFileRoute } from "@tanstack/react-router";
import { handlePhotoSeen } from "../../lib/witness.server";

// POST /api/photos/seen  { sha256, dhash, sessionId, sample }: was this photo already used on another job?
export const Route = createFileRoute("/api/photos/seen")({
  server: {
    handlers: {
      POST: async ({ request }) => handlePhotoSeen(request),
    },
  },
});
