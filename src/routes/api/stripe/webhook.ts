import { createFileRoute } from "@tanstack/react-router";
import { handleStripeWebhook } from "@/lib/wellness/billing";

export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        return handleStripeWebhook(raw, request.headers.get("stripe-signature"));
      },
    },
  },
});
