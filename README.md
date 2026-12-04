# Wellness Mirror

A live recovery coach with a free Open plan and a paid Plus membership.

Open includes 4 check-ins a month, a plan from the signals you report, and 7 days of history. Plus ($19/month or $149/year) adds a daily check-in, a model-written plan, an optional camera note, a voice note, and the full trend.

## Billing

Checkout uses Stripe when these server variables are set:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_PLUS_MONTH`
- `STRIPE_PRICE_PLUS_YEAR`

The webhook is `POST /api/stripe/webhook`. Without those variables, a preview can still turn Plus on for the signed-in account. That preview membership is not a charge.

## Run locally

```bash
npm install
npm run dev
```

The dev server listens on port 8080.
