export const GOAL_IDS = [
  "Lose weight",
  "Build muscle",
  "Improve recovery",
  "Train for endurance",
  "Stay healthy",
] as const;

export type Goal = (typeof GOAL_IDS)[number];

export const POSTURES = ["Good", "Fair", "Needs attention"] as const;
export type Posture = (typeof POSTURES)[number];

export const ACTIVITIES = ["Low", "Moderate", "High"] as const;
export type Activity = (typeof ACTIVITIES)[number];

export type Level3 = "Low" | "Moderate" | "High";
export type Recovery = "Ready" | "Moderate" | "Low";

export type SelfReport = {
  sleepHours: number;
  energy: number;
  soreness: number;
  stress: number;
  hydration: number;
  posture: Posture;
  note: string;
};

export type Meal = { name: string; why: string };

export type SessionPlan = {
  title: string;
  minutes: number;
  moves: string[];
};

export type Narrative = {
  summary: string;
  suggestions: string[];
  dietFocus: string;
  meals: Meal[];
  trainingNote: string;
  session: SessionPlan;
  recoveryNote: string;
  supplies: string[];
  cameraNote: string | null;
};

export type Signals = {
  readiness: number;
  fatigue: Level3;
  hydration: Level3;
  posture: Posture;
  recovery: Recovery;
};

export type Profile = {
  goal: string;
  age: string;
  sex: string;
  height: string;
  weight: string;
  activity: string;
};

export type Checkin = {
  id: string;
  createdAt: string;
  goal: string;
  fatigue: Level3;
  hydration: Level3;
  posture: string;
  recovery: string;
  readiness: number;
  delta: number | null;
  summary: string;
  suggestions: string[];
  dietFocus: string;
  meals: Meal[];
  trainingNote: string;
  session: SessionPlan;
  recoveryNote: string;
  supplies: string[];
  cameraNote: string | null;
  selfReport: SelfReport;
  usedCamera: boolean;
  actionsDone: boolean[];
  source: "grok" | "signals";
};

export type AnalyzeInput = {
  goal: Goal;
  age: string;
  sex: string;
  height: string;
  weight: string;
  activity: "" | Activity;
  feel: SelfReport;
  image: string | null;
  agreed: true;
};

export type MembershipView = {
  plan: "free" | "plus";
  status: "free" | "active" | "past_due" | "canceled";
  interval: "month" | "year" | null;
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  plus: boolean;
  checkinsUsed: number;
  checkinsLimit: number | null;
  olderHidden: number;
  billingMode: "stripe" | "preview" | "unconfigured";
};

export type HomeData = {
  profile: Profile | null;
  checkins: Checkin[];
  membership: MembershipView;
};

export function isGoal(value: string): value is Goal {
  return (GOAL_IDS as readonly string[]).includes(value);
}
