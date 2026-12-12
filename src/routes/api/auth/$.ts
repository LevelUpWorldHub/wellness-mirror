import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";
import { rewriteLegacyCallbackRequest } from "@/lib/auth/legacy-callback";

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(rewriteLegacyCallbackRequest(request)),
      POST: ({ request }) => auth.handler(rewriteLegacyCallbackRequest(request)),
    },
  },
});
