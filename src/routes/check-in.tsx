import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, Dumbbell, Footprints, HeartPulse, Leaf, Scale } from "lucide-react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { analyzeCheckIn, getHome } from "@/lib/wellness/server";
import type { MembershipView } from "@/lib/wellness/types";
import {
  ACTIVITIES,
  POSTURES,
  isGoal,
  type Activity,
  type AnalyzeInput,
  type Checkin,
  type Goal,
  type Posture,
  type SelfReport,
} from "@/lib/wellness/types";
import { AccountForm } from "@/components/wellness/account-form";
import {
  BreathMark,
  Button,
  Card,
  Eyebrow,
  Label,
  Logo,
  SelectInput,
  Shell,
  StepRail,
  TextInput,
  buttonClass,
} from "@/components/wellness/chrome";
import { MirrorCapture } from "@/components/wellness/mirror";
import { PlanView } from "@/components/wellness/plan-view";
import { cn } from "@/lib/utils";

const DRAFT_KEY = "wm.draft.v1";
const STEP_KEY = "wm.step.v1";
const STEPS = ["breath", "goal", "profile", "feel", "consent", "mirror", "plan"] as const;
type Step = (typeof STEPS)[number];

type Draft = Omit<AnalyzeInput, "agreed" | "goal" | "feel"> & {
  agreed: boolean;
  goal: Goal | "";
  feel: SelfReport;
};

const GOAL_META: { id: Goal; icon: typeof Scale; blurb: string }[] = [
  { id: "Lose weight", icon: Scale, blurb: "A lighter week, not a crash." },
  { id: "Build muscle", icon: Dumbbell, blurb: "Hard work only when you're ready." },
  { id: "Improve recovery", icon: HeartPulse, blurb: "Sleep, food, and easier days." },
  { id: "Train for endurance", icon: Footprints, blurb: "Keep the engine. Skip junk miles." },
  { id: "Stay healthy", icon: Leaf, blurb: "Steady habits over heroics." },
];

function defaultDraft(): Draft {
  return {
    goal: "",
    age: "",
    sex: "",
    height: "",
    weight: "",
    activity: "",
    feel: {
      sleepHours: 7,
      energy: 6,
      soreness: 3,
      stress: 4,
      hydration: 6,
      posture: "Fair",
      note: "",
    },
    image: null,
    agreed: false,
  };
}

function isStep(value: string | null): value is Step {
  return !!value && (STEPS as readonly string[]).includes(value);
}

function loadDraft(): Draft {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return defaultDraft();
    const parsed = JSON.parse(raw) as Partial<Draft>;
    const base = defaultDraft();
    const goal = typeof parsed.goal === "string" && isGoal(parsed.goal) ? parsed.goal : "";
    const activity =
      parsed.activity === "Low" || parsed.activity === "Moderate" || parsed.activity === "High" ? parsed.activity : "";
    return {
      ...base,
      ...parsed,
      goal,
      activity,
      feel: { ...base.feel, ...parsed.feel },
      image: typeof parsed.image === "string" ? parsed.image : null,
      agreed: Boolean(parsed.agreed),
    };
  } catch {
    return defaultDraft();
  }
}

export const Route = createFileRoute("/check-in")({
  head: () => ({ meta: [{ title: "Check-in · Wellness Mirror" }] }),
  component: CheckInPage,
});

function CheckInPage() {
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("breath");
  const [draft, setDraft] = useState<Draft>(defaultDraft);
  const [hydrated, setHydrated] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState("Inhale");
  const [result, setResult] = useState<Checkin | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [membership, setMembership] = useState<MembershipView | null>(null);
  const [membershipReady, setMembershipReady] = useState(false);
  const started = useRef(false);
  const filledProfile = useRef(false);

  useEffect(() => {
    const stored = loadDraft();
    setDraft(stored);
    const saved = sessionStorage.getItem(STEP_KEY);
    if (isStep(saved) && (saved !== "plan" || stored.agreed)) setStep(saved);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const payload = draft.image && draft.image.length > 400_000 ? { ...draft, image: null } : draft;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
    } catch {
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...payload, image: null }));
      } catch {
        /* quota */
      }
    }
    sessionStorage.setItem(STEP_KEY, step);
  }, [draft, hydrated, step]);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const t = ((Date.now() - startedAt) % 10000) / 1000;
      setPhaseLabel(t < 4 ? "Inhale" : t < 6 ? "Hold" : "Exhale");
    }, 200);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user || filledProfile.current) return;
    filledProfile.current = true;
    getHome()
      .then((home) => {
        setMembership(home.membership);
        const profile = home.profile;
        if (!profile) return;
        setDraft((current) => ({
          ...current,
          goal: current.goal || (isGoal(profile.goal) ? profile.goal : current.goal),
          age: current.age || profile.age,
          sex: current.sex || profile.sex,
          height: current.height || profile.height,
          weight: current.weight || profile.weight,
          activity:
            current.activity || (ACTIVITIES.includes(profile.activity as Activity) ? (profile.activity as Activity) : ""),
        }));
      })
      .catch(() => {
        filledProfile.current = false;
      })
      .finally(() => setMembershipReady(true));
  }, [user]);

  function go(next: Step) {
    setError(null);
    setStep(next);
  }

  function back() {
    const index = STEPS.indexOf(step);
    if (index <= 0) {
      void navigate({ to: "/" });
      return;
    }
    go(STEPS[index - 1] ?? "breath");
  }

  async function run() {
    if (!isGoal(draft.goal) || !draft.agreed) return;
    setRunning(true);
    setError(null);
    try {
      const checkin = await analyzeCheckIn({
        data: { ...draft, goal: draft.goal, agreed: true },
      });
      setResult(checkin);
      sessionStorage.removeItem(DRAFT_KEY);
      sessionStorage.removeItem(STEP_KEY);
    } catch (err) {
      started.current = false;
      const message = err instanceof Error ? err.message : "Could not save this check-in.";
      setError(message.toLowerCase().includes("unauthorized") ? "Sign in to save this plan." : message);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    if (step !== "plan" || !user || result || running || !hydrated || !membershipReady) return;
    if (membership && !membership.plus && (membership.checkinsLimit ?? 0) <= membership.checkinsUsed) return;
    if (started.current) return;
    started.current = true;
    void run();
    // Draft is current when the plan step opens or the session appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, user, result, hydrated, membership, membershipReady]);

  const index = Math.max(0, STEPS.indexOf(step));
  const blocked = Boolean(
    membership && !membership.plus && membership.checkinsLimit != null && membership.checkinsUsed >= membership.checkinsLimit,
  );

  return (
    <Shell>
      <Card className="wm-enter" key={step}>
        <div className="mb-6 flex items-center justify-between gap-3">
          <Logo />
          {step !== "plan" && (
            <button type="button" onClick={back} className="inline-flex min-h-11 items-center gap-1 text-sm text-dim hover:text-teal">
              <ChevronLeft className="size-4" aria-hidden />
              Back
            </button>
          )}
        </div>
        {step !== "breath" && step !== "plan" && <StepRail index={index - 1} total={5} />}

        {step === "breath" && (
          <div className="flex flex-col items-center py-4 text-center">
            <BreathMark />
            <h1 className="mt-8 font-display text-4xl text-ink">{phaseLabel}.</h1>
            <p className="mt-3 max-w-xs text-base leading-relaxed text-pretty text-muted">
              One slow breath, then we'll set up today's check-in. It takes about a minute.
            </p>
            <Button className="mt-8" onClick={() => go("goal")}>
              I'm ready
            </Button>
          </div>
        )}

        {step === "goal" && (
          <div>
            <Eyebrow>Focus</Eyebrow>
            <h1 className="font-display text-3xl leading-tight text-balance text-ink">What's the main aim?</h1>
            <p className="mt-2 mb-5 text-base text-muted">The plan bends around this. You can change it next time.</p>
            <div className="mb-5 space-y-2">
              {GOAL_META.map((goal) => {
                const Icon = goal.icon;
                const selected = draft.goal === goal.id;
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={() => setDraft((current) => ({ ...current, goal: goal.id }))}
                    className={cn(
                      "flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors",
                      selected ? "border-teal bg-teal/10 text-teal" : "border-border bg-bg text-ink hover:border-teal",
                    )}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden />
                    <span>
                      <span className="block text-sm font-semibold">{goal.id}</span>
                      <span className={cn("block text-sm", selected ? "text-teal" : "text-muted")}>{goal.blurb}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <Button disabled={!isGoal(draft.goal)} onClick={() => go("profile")}>
              Continue
            </Button>
          </div>
        )}

        {step === "profile" && (
          <div>
            <Eyebrow>You</Eyebrow>
            <h1 className="font-display text-3xl leading-tight text-balance text-ink">Only what you want to share.</h1>
            <p className="mt-2 mb-5 text-base text-muted">Skip any of this. It only tunes portions and tone.</p>
            <div className="mb-3 grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="age">Age range</Label>
                <SelectInput id="age" value={draft.age} onChange={(event) => setDraft((d) => ({ ...d, age: event.target.value }))}>
                  <option value="">Skip</option>
                  {["18-24", "25-34", "35-44", "45-54", "55+"].map((age) => (
                    <option key={age}>{age}</option>
                  ))}
                </SelectInput>
              </div>
              <div>
                <Label htmlFor="sex">Sex</Label>
                <SelectInput id="sex" value={draft.sex} onChange={(event) => setDraft((d) => ({ ...d, sex: event.target.value }))}>
                  <option value="">Skip</option>
                  {["Female", "Male", "Non-binary", "Other", "Prefer not to say"].map((sex) => (
                    <option key={sex}>{sex}</option>
                  ))}
                </SelectInput>
              </div>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="height">Height</Label>
                <TextInput
                  id="height"
                  placeholder="5 ft 10 in"
                  value={draft.height}
                  onChange={(event) => setDraft((d) => ({ ...d, height: event.target.value }))}
                />
              </div>
              <div>
                <Label htmlFor="weight">Weight</Label>
                <TextInput
                  id="weight"
                  placeholder="165 lb"
                  value={draft.weight}
                  onChange={(event) => setDraft((d) => ({ ...d, weight: event.target.value }))}
                />
              </div>
            </div>
            <div className="mb-5">
              <Label>Usual activity</Label>
              <div className="grid grid-cols-3 gap-2">
                {ACTIVITIES.map((activity) => (
                  <button
                    key={activity}
                    type="button"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        activity: current.activity === activity ? "" : activity,
                      }))
                    }
                    className={cn(
                      "min-h-11 rounded-xl border text-sm font-medium",
                      draft.activity === activity ? "border-teal bg-teal/10 text-teal" : "border-border bg-bg text-ink",
                    )}
                  >
                    {activity}
                  </button>
                ))}
              </div>
            </div>
            <Button onClick={() => go("feel")}>Continue</Button>
          </div>
        )}

        {step === "feel" && (
          <div>
            <Eyebrow>Right now</Eyebrow>
            <h1 className="font-display text-3xl leading-tight text-balance text-ink">How does today actually feel?</h1>
            <p className="mt-2 mb-5 text-base text-muted">These signals set your readiness. The camera is optional later.</p>
            <Signal
              label="Sleep"
              hint="Hours last night"
              min={0}
              max={12}
              step={0.5}
              value={draft.feel.sleepHours}
              display={`${draft.feel.sleepHours}h`}
              onChange={(sleepHours) => setDraft((d) => ({ ...d, feel: { ...d.feel, sleepHours } }))}
            />
            <Signal
              label="Energy"
              hint="1 drained · 10 lit up"
              min={1}
              max={10}
              step={1}
              value={draft.feel.energy}
              display={String(draft.feel.energy)}
              onChange={(energy) => setDraft((d) => ({ ...d, feel: { ...d.feel, energy } }))}
            />
            <Signal
              label="Soreness"
              hint="1 fresh · 10 wrecked"
              min={1}
              max={10}
              step={1}
              value={draft.feel.soreness}
              display={String(draft.feel.soreness)}
              onChange={(soreness) => setDraft((d) => ({ ...d, feel: { ...d.feel, soreness } }))}
            />
            <Signal
              label="Stress"
              hint="1 calm · 10 wired"
              min={1}
              max={10}
              step={1}
              value={draft.feel.stress}
              display={String(draft.feel.stress)}
              onChange={(stress) => setDraft((d) => ({ ...d, feel: { ...d.feel, stress } }))}
            />
            <Signal
              label="Hydration"
              hint="1 parched · 10 well watered"
              min={1}
              max={10}
              step={1}
              value={draft.feel.hydration}
              display={String(draft.feel.hydration)}
              onChange={(hydration) => setDraft((d) => ({ ...d, feel: { ...d.feel, hydration } }))}
            />
            <div className="mb-5">
              <Label>Posture</Label>
              <div className="grid grid-cols-3 gap-2">
                {POSTURES.map((posture) => (
                  <button
                    key={posture}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, feel: { ...d.feel, posture: posture as Posture } }))}
                    className={cn(
                      "min-h-12 rounded-xl border px-1 text-sm leading-tight font-medium",
                      draft.feel.posture === posture ? "border-teal bg-teal/10 text-teal" : "border-border bg-bg text-ink",
                    )}
                  >
                    {posture}
                  </button>
                ))}
              </div>
            </div>
            <div className="mb-5">
              <Label htmlFor="note">Anything else</Label>
              <TextInput
                id="note"
                placeholder="Optional. A late flight, a race, a cold office."
                maxLength={280}
                value={draft.feel.note}
                onChange={(event) => setDraft((d) => ({ ...d, feel: { ...d.feel, note: event.target.value } }))}
              />
            </div>
            <Button onClick={() => go("consent")}>Continue</Button>
          </div>
        )}

        {step === "consent" && (
          <div>
            <Eyebrow>Before we look</Eyebrow>
            <h1 className="font-display text-3xl leading-tight text-balance text-ink">This is a wellness tool, not a medical device.</h1>
            <div className="mt-4 mb-5 rounded-xl border border-amber/40 bg-amber/10 px-4 py-4 text-sm leading-relaxed text-muted">
              <p className="mb-2 text-xs font-semibold tracking-widest text-amber uppercase">Wellness guidance only</p>
              It does not diagnose, treat, cure, or prevent any condition. Fatigue, hydration, posture, and recovery
              here are estimates from what you report, plus an optional photo. They are not medical findings. If you
              have eye pain, vision changes, severe fatigue, chest pain, or dizziness, stop and talk to a clinician.
            </div>
            <label className="mb-5 flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 size-5 accent-teal"
                checked={draft.agreed}
                onChange={() => setDraft((d) => ({ ...d, agreed: !d.agreed }))}
              />
              <span className="text-sm leading-relaxed text-muted">
                I understand this is for wellness only and not a substitute for professional care. This check-in is for adults.
              </span>
            </label>
            <Button disabled={!draft.agreed} onClick={() => go("mirror")}>
              I agree — continue
            </Button>
          </div>
        )}

        {step === "mirror" && membership && !membership.plus && (
          <div>
            <Eyebrow>Mirror</Eyebrow>
            <h1 className="font-display text-3xl leading-tight text-balance text-ink">The camera note is part of Plus.</h1>
            <p className="mt-2 mb-5 text-base leading-relaxed text-muted">
              Open still scores the day from how you feel. Plus can add one hedged note from a 3-second look. The frame is never stored.
            </p>
            <Button
              onClick={() => {
                setDraft((current) => ({ ...current, image: null }));
                go("plan");
              }}
            >
              Continue on Open
            </Button>
            <Link to="/pricing" className={`${buttonClass("ghost")} mt-3`}>
              See Plus
            </Link>
          </div>
        )}

        {step === "mirror" && !(membership && !membership.plus) && (
          <div>
            <Eyebrow>Mirror</Eyebrow>
            <h1 className="font-display text-3xl leading-tight text-balance text-ink">A 3-second look, if you want it.</h1>
            <p className="mt-2 mb-5 text-base leading-relaxed text-muted">
              Your scores already come from how you feel. A snapshot can add one hedged note. It is not stored.
            </p>
            <MirrorCapture image={draft.image} onChange={(image) => setDraft((d) => ({ ...d, image }))} />
            <Button className="mt-3" onClick={() => go("plan")}>
              {draft.image ? "Use this snapshot" : "Continue without a photo"}
            </Button>
          </div>
        )}

        {step === "plan" && (
          <div>
            {isPending && <p className="text-sm text-muted">Checking your account…</p>}
            {!isPending && !user && !result && (
              <div>
                <Eyebrow>Save</Eyebrow>
                <h1 className="font-display text-3xl leading-tight text-balance text-ink">Save this to your trend.</h1>
                <p className="mt-2 mb-6 text-base leading-relaxed text-muted">
                  Sign in once. The plan is stored on your account. The photo, if you took one, is not.
                </p>
                <AccountForm next="/check-in" onSuccess={() => undefined} />
              </div>
            )}
            {!isPending && user && !result && blocked && (
              <div>
                <Eyebrow>Open</Eyebrow>
                <h1 className="font-display text-3xl leading-tight text-balance text-ink">You've used this month's free check-ins.</h1>
                <p className="mt-2 mb-6 text-base leading-relaxed text-muted">
                  Open includes {membership?.checkinsLimit ?? 4} a month. Plus keeps the mirror open every day, with the model and the voice note.
                </p>
                <Link to="/pricing" className={buttonClass("primary")}>
                  See Plus
                </Link>
              </div>
            )}
            {!isPending && user && !result && !blocked && (
              <div className="flex flex-col items-center py-6 text-center">
                <div className="wm-spin size-12 rounded-full border-2 border-border border-t-teal" />
                <h1 className="mt-6 font-display text-3xl text-ink">Shaping today's plan</h1>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
                  {membership?.plus
                    ? "The model is reading your signals. This usually takes a few seconds."
                    : "Shaping today's plan from the signals you reported."}
                </p>
                {error && (
                  <div className="mt-6 w-full">
                    <p className="mb-3 text-sm text-amber">{error}</p>
                    {error.toLowerCase().includes("plus") ? (
                      <Link to="/pricing" className={buttonClass("primary")}>
                        See Plus
                      </Link>
                    ) : (
                      <Button
                        onClick={() => {
                          started.current = false;
                          void run();
                        }}
                      >
                        Try again
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
            {result && (
              <div>
                <Eyebrow>Today</Eyebrow>
                <h1 className="mb-5 font-display text-3xl text-ink">Your plan is saved.</h1>
                <PlanView checkin={result} allowVoice={membership?.plus === true} />
                <Link
                  to="/"
                  className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-teal px-5 font-semibold text-on-teal"
                >
                  Open my trend
                </Link>
              </div>
            )}
          </div>
        )}
      </Card>
    </Shell>
  );
}

function Signal({
  label,
  hint,
  min,
  max,
  step,
  value,
  display,
  onChange,
}: {
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="mb-5">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <label className="text-sm font-medium text-ink">{label}</label>
        <span className="font-display text-2xl leading-none text-teal tabular-nums">{display}</span>
      </div>
      <input
        className="wm-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <p className="text-sm text-dim">{hint}</p>
    </div>
  );
}
