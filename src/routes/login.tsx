import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AccountForm } from "@/components/wellness/account-form";
import { Card, Eyebrow, Logo, Shell } from "@/components/wellness/chrome";

type LoginSearch = { next: string };

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const next =
      typeof search.next === "string" && search.next.startsWith("/") && !search.next.startsWith("//")
        ? search.next
        : "/";
    return { next };
  },
  component: LoginPage,
});

function LoginPage() {
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  function done() {
    if (next === "/check-in") void navigate({ to: "/check-in" });
    else if (next === "/pricing") void navigate({ to: "/pricing" });
    else if (next === "/billing") void navigate({ to: "/billing" });
    else void navigate({ to: "/" });
  }
  return (
    <Shell>
      <Card>
        <Logo />
        <div className="mt-8">
          <Eyebrow>Your trend</Eyebrow>
          <h1 className="font-display text-3xl leading-tight text-balance text-ink">Sign in to keep the mirror.</h1>
          <p className="mt-3 mb-6 text-base leading-relaxed text-pretty text-muted">
            Check-ins stay on your account. The camera frame, if you use one, is never saved.
          </p>
          <AccountForm next={next} onSuccess={done} />
        </div>
      </Card>
    </Shell>
  );
}
