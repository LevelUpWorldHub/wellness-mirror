import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { startCheckout } from "@/lib/wellness/billing";
import { FREE_MONTHLY_CHECKINS, PLUS_MONTHLY_LABEL, PLUS_YEARLY_LABEL, PLUS_YEARLY_PER_MONTH } from "@/lib/wellness/plans";
import { buttonClass, Eyebrow, Logo } from "@/components/wellness/chrome";

export const Route = createFileRoute("/pricing")({
  component: PricingPage,
});

const OPEN = [
  `${FREE_MONTHLY_CHECKINS} check-ins a month`,
  "A plan from the signals you report",
  "7 days of history",
];

const PLUS = [
  "A check-in every day",
  "A plan written with the latest model",
  "Optional camera note, never stored",
  "Voice note of today's summary",
  "Full readiness trend",
];

function PricingPage() {
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function subscribe() {
    if (!user) {
      void navigate({ to: "/login", search: { next: "/pricing" } });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await startCheckout({ data: { interval } });
      if (result.destination === "stripe") {
        window.location.assign(result.href);
        return;
      }
      void navigate({ to: "/billing", search: { status: "started" } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Billing didn't go through.");
      setBusy(false);
    }
  }

  const price = interval === "year" ? PLUS_YEARLY_LABEL : PLUS_MONTHLY_LABEL;
  const cadence = interval === "year" ? `${PLUS_YEARLY_PER_MONTH}/mo, billed yearly` : "billed monthly";

  return (
    <div className="mx-auto min-h-dvh w-full max-w-3xl px-4 py-6 sm:px-6">
      <header className="mb-8 flex items-center justify-between gap-3">
        <Link to="/">
          <Logo />
        </Link>
        {user ? (
          <Link to="/billing" className="text-sm font-semibold text-muted">
            Your plan
          </Link>
        ) : (
          <Link to="/login" search={{ next: "/pricing" }} className="text-sm font-semibold text-muted">
            Sign in
          </Link>
        )}
      </header>
      <Eyebrow>Membership</Eyebrow>
      <h1 className="max-w-xl font-display text-4xl leading-tight text-balance text-ink">
        Open is free. Plus is the mirror every day.
      </h1>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-muted">
        Same check-in either way. Plus unlocks the model, the voice note, and the longer trend. Cancel whenever you want.
      </p>

      <div className="mt-6 inline-flex rounded-xl border border-border bg-surface p-1" role="group" aria-label="Billing period">
        {(["month", "year"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setInterval(value)}
            className={
              interval === value
                ? "min-h-11 rounded-lg bg-teal px-4 text-sm font-semibold text-on-teal"
                : "min-h-11 rounded-lg px-4 text-sm font-semibold text-muted"
            }
          >
            {value === "month" ? "Monthly" : "Yearly"}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-border bg-surface px-5 py-6">
          <h2 className="font-display text-3xl text-ink">Open</h2>
          <p className="mt-2 font-display text-4xl text-ink">$0</p>
          <p className="mt-1 text-sm text-muted">Stay on the account you already have.</p>
          <ul className="mt-5 space-y-2">
            {OPEN.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-muted">
                <Check className="mt-0.5 size-4 shrink-0 text-sage" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
          {user ? (
            <Link to="/" className={`${buttonClass("ghost")} mt-6`}>
              Use Open
            </Link>
          ) : (
            <Link to="/login" search={{ next: "/" }} className={`${buttonClass("ghost")} mt-6`}>
              {isPending ? "Checking account…" : "Create a free account"}
            </Link>
          )}
        </section>

        <section className="rounded-2xl border border-teal bg-surface px-5 py-6">
          <p className="text-xs font-semibold tracking-widest text-teal uppercase">Recommended</p>
          <h2 className="mt-2 font-display text-3xl text-ink">Plus</h2>
          <p className="mt-2 font-display text-4xl text-ink">
            {price}
            <span className="ml-1 font-sans text-base font-medium text-muted">{interval === "year" ? "/year" : "/month"}</span>
          </p>
          <p className="mt-1 text-sm text-muted">{cadence}. Cancel any time.</p>
          <ul className="mt-5 space-y-2">
            {PLUS.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-muted">
                <Check className="mt-0.5 size-4 shrink-0 text-teal" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy || isPending} onClick={() => void subscribe()} className={`${buttonClass("primary")} mt-6`}>
            {busy ? "Opening checkout…" : user ? "Continue with Plus" : "Sign in to start Plus"}
          </button>
        </section>
      </div>

      {error && <p className="mt-4 text-sm text-amber">{error}</p>}
      <p className="mt-8 max-w-xl text-xs leading-relaxed text-dim">
        Wellness guidance only. Not a medical device, and not a diagnosis. Cards are charged through Stripe when billing is live. A preview membership is recorded on your account and is not a charge.
      </p>
    </div>
  );
}
