import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getBilling, openBillingPortal, setRenewal, startCheckout } from "@/lib/wellness/billing";
import { PLUS_MONTHLY_LABEL, PLUS_YEARLY_LABEL } from "@/lib/wellness/plans";
import type { MembershipView } from "@/lib/wellness/types";
import { buttonClass, Card, Eyebrow, Logo, Shell } from "@/components/wellness/chrome";

type BillingSearch = { status?: "started" | "back" };

export const Route = createFileRoute("/billing")({
  validateSearch: (search: Record<string, unknown>): BillingSearch => {
    const status = search.status === "started" || search.status === "back" ? search.status : undefined;
    return { status };
  },
  component: BillingPage,
});

function BillingPage() {
  const { status } = Route.useSearch();
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const [membership, setMembership] = useState<MembershipView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      void navigate({ to: "/login", search: { next: "/billing" } });
      return;
    }
    let cancel = false;
    getBilling()
      .then((next) => {
        if (!cancel) setMembership(next);
      })
      .catch(() => {
        if (!cancel) setError("Your membership didn't load. Refresh and try again.");
      });
    return () => {
      cancel = true;
    };
  }, [user, isPending, navigate]);

  async function checkout(interval: "month" | "year") {
    setBusy(interval);
    setError(null);
    try {
      const result = await startCheckout({ data: { interval } });
      if (result.destination === "stripe") {
        window.location.assign(result.href);
        return;
      }
      const next = await getBilling();
      setMembership(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Billing didn't go through.");
    } finally {
      setBusy(null);
    }
  }

  async function renewal(cancel: boolean) {
    setBusy(cancel ? "cancel" : "resume");
    setError(null);
    try {
      setMembership(await setRenewal({ data: { cancel } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update renewal.");
    } finally {
      setBusy(null);
    }
  }

  async function portal() {
    setBusy("portal");
    setError(null);
    try {
      const result = await openBillingPortal();
      if (result.destination === "stripe") window.location.assign(result.href);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Billing didn't go through.");
      setBusy(null);
    }
  }

  const renews = membership?.renewsAt
    ? new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" }).format(new Date(membership.renewsAt))
    : null;
  const price =
    membership?.interval === "year" ? `${PLUS_YEARLY_LABEL}/year` : membership?.interval === "month" ? `${PLUS_MONTHLY_LABEL}/month` : null;

  return (
    <Shell>
      <Card>
        <div className="mb-8 flex items-center justify-between gap-3">
          <Link to="/">
            <Logo />
          </Link>
          <Link to="/pricing" className="text-sm font-semibold text-muted">
            Plans
          </Link>
        </div>
        <Eyebrow>Membership</Eyebrow>
        {!membership && !error && <p className="text-sm text-muted">Opening your plan…</p>}
        {membership && (
          <div>
            <h1 className="font-display text-4xl text-ink">{membership.plus ? "Plus" : "Open"}</h1>
            <p className="mt-2 text-base leading-relaxed text-muted">
              {membership.plus
                ? `${price ?? "Plus"}. ${membership.cancelAtPeriodEnd ? `Ends ${renews}.` : `Renews ${renews}.`}`
                : membership.status === "past_due"
                  ? "The last payment didn't go through. Update the card to keep Plus."
                  : `Free includes ${membership.checkinsLimit} check-ins a month. You've used ${membership.checkinsUsed}.`}
            </p>
            {status === "started" && membership.plus && (
              <p className="mt-3 text-sm text-sage">Plus is on. Today's check-in is ready whenever you are.</p>
            )}
            {membership.billingMode === "preview" && (
              <p className="mt-3 text-sm text-dim">
                This preview records the membership on your account. It does not charge a card. Published billing uses Stripe.
              </p>
            )}
            <div className="mt-6 space-y-3">
              {!membership.plus && (
                <>
                  <button type="button" className={buttonClass("primary")} disabled={busy !== null} onClick={() => void checkout("year")}>
                    {busy === "year" ? "Starting Plus…" : `Plus yearly · ${PLUS_YEARLY_LABEL}`}
                  </button>
                  <button type="button" className={buttonClass("ghost")} disabled={busy !== null} onClick={() => void checkout("month")}>
                    {busy === "month" ? "Starting Plus…" : `Plus monthly · ${PLUS_MONTHLY_LABEL}`}
                  </button>
                </>
              )}
              {membership.plus && !membership.cancelAtPeriodEnd && (
                <button type="button" className={buttonClass("ghost")} disabled={busy !== null} onClick={() => void renewal(true)}>
                  {busy === "cancel" ? "Updating…" : "Cancel at period end"}
                </button>
              )}
              {membership.plus && membership.cancelAtPeriodEnd && (
                <button type="button" className={buttonClass("primary")} disabled={busy !== null} onClick={() => void renewal(false)}>
                  {busy === "resume" ? "Updating…" : "Keep Plus"}
                </button>
              )}
              {membership.billingMode === "stripe" && (
                <button type="button" className={buttonClass("ghost")} disabled={busy !== null} onClick={() => void portal()}>
                  {busy === "portal" ? "Opening…" : "Payment method"}
                </button>
              )}
              {membership.plus && (
                <Link to="/check-in" className={buttonClass(membership.cancelAtPeriodEnd ? "ghost" : "primary")}>
                  Start today's check-in
                </Link>
              )}
            </div>
          </div>
        )}
        {error && <p className="mt-4 text-sm text-amber">{error}</p>}
      </Card>
    </Shell>
  );
}
