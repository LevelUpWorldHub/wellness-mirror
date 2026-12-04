import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { UserButton } from "@/lib/auth/gates";
import { getHome, setAction } from "@/lib/wellness/server";
import type { Checkin, HomeData } from "@/lib/wellness/types";
import { BreathMark, Card, Eyebrow, Logo, Shell, buttonClass } from "@/components/wellness/chrome";
import { PlanView } from "@/components/wellness/plan-view";

export const Route = createFileRoute("/")({
  component: Home,
});

function greeting(name: string | null | undefined) {
  const hour = new Date().getHours();
  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = name && !name.includes("@") ? name.split(" ")[0] : null;
  return first ? `${part}, ${first}.` : `${part}.`;
}

function dayKey(iso: string) {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function streakCount(checkins: Checkin[]) {
  const days = new Set(checkins.map((checkin) => dayKey(checkin.createdAt)));
  const cursor = new Date();
  if (!days.has(dayKey(cursor.toISOString()))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days.has(dayKey(cursor.toISOString()))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function isToday(iso: string) {
  return dayKey(iso) === dayKey(new Date().toISOString());
}

function Home() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) {
    return (
      <Shell>
        <Card>
          <Logo />
          <p className="mt-8 text-base text-muted">Opening your mirror…</p>
        </Card>
      </Shell>
    );
  }
  if (!user) return <Welcome />;
  return <Dashboard name={user.displayName} />;
}

function Welcome() {
  return (
    <Shell>
      <Card>
        <Logo />
        <div className="mt-8 flex flex-col items-center text-center">
          <BreathMark />
          <div className="mt-8">
            <Eyebrow>Live recovery coach</Eyebrow>
            <h1 className="font-display text-4xl leading-tight text-balance text-ink">
              Your real-time <em className="text-teal italic">wellness mirror.</em>
            </h1>
            <p className="mt-3 text-base leading-relaxed text-pretty text-muted">
              Tell it how you slept, how sore you are, and what you're training for. Get food, a session, and a
              recovery note for the rest of today.
            </p>
          </div>
        </div>
        <div className="mt-8 space-y-3">
          <Link to="/check-in" className={buttonClass("primary")}>
            Start today's check-in
          </Link>
          <Link to="/login" search={{ next: "/" }} className={buttonClass("ghost")}>
            I already have an account
          </Link>
          <Link to="/pricing" className="inline-flex min-h-11 w-full items-center justify-center text-sm font-semibold text-teal">
            Plans · Open is free, Plus is $19/month
          </Link>
        </div>
        <details className="mt-6 rounded-xl border border-border bg-bg px-4 py-3">
          <summary className="min-h-11 cursor-pointer text-sm font-medium text-ink">How the mirror works</summary>
          <ol className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
            <li>1. A breath, then your goal and how you actually feel.</li>
            <li>2. An optional 3-second look. The frame is not saved.</li>
            <li>3. A plan written for today, kept on your account so you can see the trend.</li>
          </ol>
        </details>
        <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-dim">
          <Shield className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Wellness tool only. Not a medical device. It does not diagnose, treat, or read disease from your face.
        </p>
      </Card>
    </Shell>
  );
}

function Dashboard({ name }: { name: string | null }) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    getHome()
      .then((home) => {
        if (cancel) return;
        setData(home);
        setSelectedId((current) => current ?? home.checkins[0]?.id ?? null);
      })
      .catch(() => {
        if (!cancel) setError("Your history didn't load. Refresh and try again.");
      });
    return () => {
      cancel = true;
    };
  }, []);

  const selected = data?.checkins.find((checkin) => checkin.id === selectedId) ?? data?.checkins[0] ?? null;
  const streak = useMemo(() => (data ? streakCount(data.checkins) : 0), [data]);
  const checkedToday = selected ? isToday(data?.checkins[0]?.createdAt ?? "") : false;
  const points = useMemo(() => {
    if (!data) return [];
    return [...data.checkins]
      .slice(0, 14)
      .reverse()
      .map((checkin) => ({
        label: new Intl.DateTimeFormat(undefined, { month: "numeric", day: "numeric" }).format(new Date(checkin.createdAt)),
        readiness: checkin.readiness,
      }));
  }, [data]);

  async function toggle(index: number, done: boolean) {
    if (!selected) return;
    const id = selected.id;
    setData((current) => {
      if (!current) return current;
      return {
        ...current,
        checkins: current.checkins.map((checkin) =>
          checkin.id === id
            ? { ...checkin, actionsDone: checkin.actionsDone.map((value, i) => (i === index ? done : value)) }
            : checkin,
        ),
      };
    });
    try {
      await setAction({ data: { id, index, done } });
    } catch {
      setData((current) => {
        if (!current) return current;
        return {
          ...current,
          checkins: current.checkins.map((checkin) =>
            checkin.id === id
              ? { ...checkin, actionsDone: checkin.actionsDone.map((value, i) => (i === index ? !done : value)) }
              : checkin,
          ),
        };
      });
    }
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-3xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex items-start justify-between gap-3">
        <Logo />
        <div className="min-w-0 text-ink [&_.font-medium]:block [&_.font-medium]:max-w-36 [&_.font-medium]:truncate">
          <UserButton />
        </div>
      </header>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl leading-tight text-balance text-ink">{greeting(name)}</h1>
          <p className="mt-1 text-sm text-muted">
            {streak >= 2 ? `${streak}-day streak. ` : ""}
            {checkedToday ? "You've already checked in today." : "No check-in yet today."}
          </p>
        </div>
        <Link to="/check-in" className={buttonClass("primary", "sm:w-auto")}>
          {checkedToday ? "Check in again" : "Start today's check-in"}
        </Link>
      </div>

      {data && !data.membership.plus && (
        <Card className="mb-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Eyebrow>Open</Eyebrow>
              <p className="text-base text-ink">
                {data.membership.checkinsUsed} of {data.membership.checkinsLimit} check-ins used this month.
              </p>
              {data.membership.olderHidden > 0 && (
                <p className="mt-1 text-sm text-muted">
                  {data.membership.olderHidden} earlier {data.membership.olderHidden === 1 ? "check-in is" : "check-ins are"} on Plus.
                </p>
              )}
              {data.membership.status === "past_due" && (
                <p className="mt-1 text-sm text-amber">The last payment didn't go through.</p>
              )}
            </div>
            <Link to="/pricing" className={buttonClass("primary", "sm:w-auto")}>
              See Plus
            </Link>
          </div>
        </Card>
      )}
      {data?.membership.plus && (
        <p className="mb-4 text-sm text-muted">
          Plus {data.membership.cancelAtPeriodEnd ? "ends" : "renews"}{" "}
          {data.membership.renewsAt
            ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(data.membership.renewsAt))
            : "soon"}
          .{" "}
          <Link to="/billing" className="font-semibold text-teal">
            Manage
          </Link>
        </p>
      )}

      {error && <p className="mb-4 text-sm text-amber">{error}</p>}
      {!data && !error && (
        <Card>
          <p className="text-sm text-muted">Loading your trend…</p>
        </Card>
      )}
      {data && data.checkins.length === 0 && (
        <Card>
          <Eyebrow>First look</Eyebrow>
          <h2 className="font-display text-3xl text-balance text-ink">A minute of signals. A plan for the rest of the day.</h2>
          <p className="mt-3 mb-6 text-base leading-relaxed text-muted">
            Sleep, energy, soreness, and an optional glance. Nothing here is a diagnosis.
          </p>
          <Link to="/check-in" className={buttonClass("primary")}>
            Begin check-in
          </Link>
        </Card>
      )}
      {selected && (
        <div className="space-y-4">
          <Card>
            <PlanView
              checkin={selected}
              allowVoice={data?.membership.plus === true}
              onToggle={(index, done) => void toggle(index, done)}
            />
          </Card>
          {points.length >= 2 && <Trend points={points} />}
          {data && data.checkins.length > 1 && (
            <Card>
              <h2 className="mb-3 text-xs font-semibold tracking-widest text-muted uppercase">Earlier check-ins</h2>
              <ul className="divide-y divide-border">
                {data.checkins.map((checkin) => {
                  const when = new Intl.DateTimeFormat(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  }).format(new Date(checkin.createdAt));
                  const active = checkin.id === selected.id;
                  return (
                    <li key={checkin.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(checkin.id)}
                        className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left"
                      >
                        <span>
                          <span className={active ? "text-teal" : "text-ink"}>{when}</span>
                          <span className="mt-0.5 block text-sm text-muted">{checkin.goal}</span>
                        </span>
                        <span className="font-display text-2xl text-ink tabular-nums">{checkin.readiness}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function Trend({ points }: { points: { label: string; readiness: number }[] }) {
  const [Chart, setChart] = useState<typeof import("recharts") | null>(null);
  useEffect(() => {
    void import("recharts").then(setChart);
  }, []);
  return (
    <Card>
      <h2 className="mb-4 text-xs font-semibold tracking-widest text-muted uppercase">Readiness, last {points.length}</h2>
      <div className="h-40 w-full">
        {Chart ? (
          <Chart.ResponsiveContainer width="100%" height="100%">
            <Chart.AreaChart data={points}>
              <Chart.XAxis dataKey="label" tick={{ fill: "var(--color-dim)", fontSize: 12 }} tickLine={false} axisLine={false} />
              <Chart.Tooltip
                contentStyle={{
                  background: "var(--color-surface)",
                  border: "1px solid var(--color-border)",
                  borderRadius: 12,
                  color: "var(--color-ink)",
                  fontSize: 12,
                }}
              />
              <Chart.Area
                type="monotone"
                dataKey="readiness"
                stroke="var(--color-teal)"
                fill="var(--color-teal)"
                fillOpacity={0.16}
                strokeWidth={2}
              />
            </Chart.AreaChart>
          </Chart.ResponsiveContainer>
        ) : (
          <p className="text-sm text-muted">Drawing the trend…</p>
        )}
      </div>
    </Card>
  );
}
