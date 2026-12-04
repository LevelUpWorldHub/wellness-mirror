import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import type { Checkin } from "@/lib/wellness/types";
import { cn } from "@/lib/utils";
import { SpeakButton } from "@/components/wellness/voice";

function tone(kind: "concern" | "quality", value: string) {
  if (kind === "concern") {
    if (value === "Low") return { bar: "bg-sage", text: "text-sage", width: 28 };
    if (value === "High") return { bar: "bg-danger", text: "text-danger", width: 88 };
    return { bar: "bg-amber", text: "text-amber", width: 58 };
  }
  if (value === "Good" || value === "Ready") return { bar: "bg-teal", text: "text-teal", width: 86 };
  if (value === "Needs attention" || value === "Low") return { bar: "bg-danger", text: "text-danger", width: 32 };
  return { bar: "bg-amber", text: "text-amber", width: 55 };
}

function Meter({ label, value, kind }: { label: string; value: string; kind: "concern" | "quality" }) {
  const style = tone(kind, value);
  return (
    <div className="rounded-xl border border-border bg-bg px-3 py-3">
      <p className="text-xs font-semibold tracking-widest text-dim uppercase">{label}</p>
      <p className={cn("mt-1 text-base font-semibold", style.text)}>{value}</p>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-border">
        <div className={cn("h-full rounded-full", style.bar)} style={{ width: `${style.width}%` }} />
      </div>
    </div>
  );
}

export function ReadinessRing({ value }: { value: number }) {
  const radius = 54;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (Math.max(0, Math.min(100, value)) / 100) * circ;
  return (
    <div className="relative grid size-36 shrink-0 place-items-center">
      <svg viewBox="0 0 140 140" className="size-full -rotate-90" aria-hidden>
        <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--color-border)" strokeWidth="8" />
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke="var(--color-teal)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute text-center">
        <div className="font-display text-4xl leading-none text-ink tabular-nums">{value}</div>
        <div className="mt-1 text-xs font-semibold tracking-widest text-muted uppercase">Ready</div>
      </div>
    </div>
  );
}

function Block({ kicker, kickerClass, children }: { kicker: string; kickerClass: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-bg px-4 py-4">
      <h3 className={cn("mb-2 text-xs font-semibold tracking-widest uppercase", kickerClass)}>{kicker}</h3>
      {children}
    </section>
  );
}

export function PlanView({
  checkin,
  onToggle,
  allowVoice = false,
}: {
  checkin: Checkin;
  onToggle?: (index: number, done: boolean) => void;
  allowVoice?: boolean;
}) {
  const delta = checkin.delta;
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <ReadinessRing value={checkin.readiness} />
        <div className="min-w-0">
          <p className="text-sm text-muted">{checkin.goal}</p>
          <p className="mt-1 font-display text-xl leading-snug text-balance text-ink sm:text-2xl">{checkin.summary}</p>
          {delta != null && (
            <p className="mt-2 text-sm text-muted">
              {delta === 0
                ? "Same readiness as last time."
                : delta > 0
                  ? `${delta} more ready than last time.`
                  : `${Math.abs(delta)} less ready than last time.`}
            </p>
          )}
          {allowVoice ? (
            <SpeakButton checkinId={checkin.id} />
          ) : (
            <Link to="/pricing" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-teal">
              Voice notes are on Plus
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Meter label="Fatigue" value={checkin.fatigue} kind="concern" />
        <Meter label="Hydration risk" value={checkin.hydration} kind="concern" />
        <Meter label="Posture" value={checkin.posture} kind="quality" />
        <Meter label="Recovery" value={checkin.recovery} kind="quality" />
      </div>

      <Block kicker="Today" kickerClass="text-teal">
        <ul>
          {checkin.suggestions.map((line, index) => {
            const done = Boolean(checkin.actionsDone[index]);
            const content = (
              <>
                <span
                  className={cn(
                    "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border",
                    done ? "border-teal bg-teal text-on-teal" : "border-border",
                  )}
                  aria-hidden
                >
                  {done ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
                </span>
                <span className={cn("text-sm leading-relaxed", done ? "text-muted line-through" : "text-ink")}>{line}</span>
              </>
            );
            return (
              <li key={line} className="border-b border-border last:border-b-0">
                {onToggle ? (
                  <button
                    type="button"
                    onClick={() => onToggle(index, !done)}
                    className="flex w-full items-start gap-3 py-3 text-left"
                    aria-pressed={done}
                  >
                    {content}
                  </button>
                ) : (
                  <div className="flex items-start gap-3 py-3">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      </Block>

      <Block kicker="Food" kickerClass="text-sage">
        <p className="text-sm leading-relaxed text-ink">{checkin.dietFocus}</p>
        <ol className="mt-3 space-y-3">
          {checkin.meals.map((meal) => (
            <li key={meal.name}>
              <p className="text-sm font-medium text-ink">{meal.name}</p>
              <p className="text-sm leading-relaxed text-muted">{meal.why}</p>
            </li>
          ))}
        </ol>
      </Block>

      <Block kicker="Training" kickerClass="text-teal">
        <p className="text-sm leading-relaxed text-ink">{checkin.trainingNote}</p>
        <p className="mt-3 text-sm font-medium text-ink">
          {checkin.session.title}
          <span className="ml-2 font-normal text-muted tabular-nums">{checkin.session.minutes} min</span>
        </p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-sm leading-relaxed text-muted">
          {checkin.session.moves.map((move) => (
            <li key={move}>{move}</li>
          ))}
        </ol>
      </Block>

      <Block kicker="Recovery" kickerClass="text-amber">
        <p className="text-sm leading-relaxed text-ink">{checkin.recoveryNote}</p>
      </Block>

      <Block kicker="Kitchen list" kickerClass="text-mist">
        <ul className="space-y-1.5 text-sm leading-relaxed text-ink">
          {checkin.supplies.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Block>

      {checkin.cameraNote && (
        <p className="text-sm leading-relaxed text-muted">
          <span className="font-medium text-ink">From the mirror. </span>
          {checkin.cameraNote}
        </p>
      )}

      <p className="text-xs leading-relaxed text-dim">
        {checkin.source === "grok" ? "Plan written with Grok." : "Plan built from your check-in signals."} Wellness
        guidance only — not a diagnosis. The snapshot, if you took one, was not saved.
      </p>
    </div>
  );
}
