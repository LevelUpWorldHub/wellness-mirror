import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { localNarrative, mergeNarrative, scoreSignals } from "@/lib/wellness/plan";
import { readMembership } from "@/lib/wellness/billing";
import { FREE_MONTHLY_CHECKINS } from "@/lib/wellness/plans";
import {
  ACTIVITIES,
  GOAL_IDS,
  POSTURES,
  type Activity,
  type AnalyzeInput,
  type Checkin,
  type Goal,
  type HomeData,
  type Meal,
  type Narrative,
  type Profile,
  type SelfReport,
  type SessionPlan,
} from "@/lib/wellness/types";

const inputSchema = z.object({
  goal: z.enum(GOAL_IDS),
  age: z.string().max(40),
  sex: z.string().max(40),
  height: z.string().max(40),
  weight: z.string().max(40),
  activity: z.union([z.literal(""), z.enum(ACTIVITIES)]),
  feel: z.object({
    sleepHours: z.number().min(0).max(14),
    energy: z.number().min(1).max(10),
    soreness: z.number().min(1).max(10),
    stress: z.number().min(1).max(10),
    hydration: z.number().min(1).max(10),
    posture: z.enum(POSTURES),
    note: z.string().max(280),
  }),
  image: z.string().max(450_000).nullable(),
  agreed: z.literal(true),
});

const actionSchema = z.object({
  id: z.string().min(8).max(80),
  index: z.number().int().min(0).max(12),
  done: z.boolean(),
});

const idSchema = z.object({
  id: z.string().min(8).max(80),
});

type CheckinRow = {
  id: string;
  created_at: unknown;
  goal: string;
  fatigue: Checkin["fatigue"];
  hydration: Checkin["hydration"];
  posture: string;
  recovery: string;
  readiness: number;
  delta: number | null;
  summary: string;
  suggestions: unknown;
  diet_focus: string;
  meals: unknown;
  training_note: string;
  session_json: unknown;
  recovery_note: string;
  supplies: unknown;
  camera_note: string | null;
  self_report: unknown;
  used_camera: boolean;
  actions_done: unknown;
  source: string;
};

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  if (value && typeof value === "object") return value as T;
  return fallback;
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value) return value;
  return new Date().toISOString();
}

function mapRow(row: CheckinRow): Checkin {
  const suggestions = parseJson<string[]>(row.suggestions, []);
  const actions = parseJson<boolean[]>(row.actions_done, []);
  const selfReport = parseJson<SelfReport>(row.self_report, {
    sleepHours: 7,
    energy: 5,
    soreness: 3,
    stress: 4,
    hydration: 5,
    posture: "Fair",
    note: "",
  });
  return {
    id: row.id,
    createdAt: iso(row.created_at),
    goal: row.goal,
    fatigue: row.fatigue,
    hydration: row.hydration,
    posture: row.posture,
    recovery: row.recovery,
    readiness: Number(row.readiness) || 0,
    delta: row.delta == null ? null : Number(row.delta),
    summary: row.summary,
    suggestions,
    dietFocus: row.diet_focus,
    meals: parseJson<Meal[]>(row.meals, []),
    trainingNote: row.training_note,
    session: parseJson<SessionPlan>(row.session_json, { title: "Session", minutes: 20, moves: [] }),
    recoveryNote: row.recovery_note,
    supplies: parseJson<string[]>(row.supplies, []),
    cameraNote: row.camera_note,
    selfReport,
    usedCamera: Boolean(row.used_camera),
    actionsDone: suggestions.map((_, index) => Boolean(actions[index])),
    source: row.source === "grok" ? "grok" : "signals",
  };
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1] ?? text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no json");
  return JSON.parse(body.slice(start, end + 1));
}

function promptFor(input: AnalyzeInput, signals: ReturnType<typeof scoreSignals>) {
  return `Write today's wellness plan as JSON only. No markdown.

This is general wellness coaching for an adult. It is not medicine.
Never diagnose, name a disease, estimate BMI, comment on body size, attractiveness, age, or skin.
Never recommend fasting, crash diets, drug doses, or supplements as treatment.
Food first. Training should match the readiness number, not the user's ambition.
Do not change or restate the numeric scores. Write practical prose.

Profile
- Goal: ${input.goal}
- Age range: ${input.age || "not shared"}
- Sex: ${input.sex || "not shared"}
- Height: ${input.height || "not shared"}
- Weight: ${input.weight || "not shared"}
- Activity: ${input.activity || "not shared"}

How they feel right now
- Sleep last night: ${input.feel.sleepHours} hours
- Energy: ${input.feel.energy}/10
- Soreness: ${input.feel.soreness}/10
- Stress: ${input.feel.stress}/10
- Hydration feel: ${input.feel.hydration}/10 (10 = well hydrated)
- Posture, their words: ${input.feel.posture}
- Note: ${input.feel.note || "none"}

Scores already decided (do not contradict them)
- Readiness: ${signals.readiness}/100
- Fatigue: ${signals.fatigue}
- Hydration risk: ${signals.hydration}
- Posture: ${signals.posture}
- Recovery: ${signals.recovery}

${
  input.image
    ? "A face photo is attached. cameraNote is one hedged sentence about visible energy or how they are holding themselves, or null if the face is unclear. Do not invent medical findings."
    : "No photo. cameraNote must be null."
}

Return this JSON shape:
{
  "summary": "one warm second-person sentence",
  "suggestions": ["four short imperative sentences"],
  "dietFocus": "one sentence",
  "meals": [{"name":"","why":""},{"name":"","why":""},{"name":"","why":""}],
  "trainingNote": "one sentence",
  "session": {"title":"","minutes":30,"moves":["","",""]},
  "recoveryNote": "one sentence",
  "supplies": ["two to four grocery items"],
  "cameraNote": null
}`;
}

async function callGrok(input: AnalyzeInput, signals: ReturnType<typeof scoreSignals>, apiKey: string) {
  const text = promptFor(input, signals);
  const userContent = input.image
    ? [
        { type: "text", text },
        { type: "image_url", image_url: { url: input.image } },
      ]
    : text;

  const base = {
    model: "grok-4.5",
    temperature: 0.4,
    max_tokens: 900,
    messages: [
      {
        role: "system",
        content:
          "You are Wellness Mirror, a calm daily coach for food, training, and recovery. You are not a clinician. Return only JSON.",
      },
      { role: "user", content: userContent },
    ],
  };

  const send = (withFormat: boolean) =>
    fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(28_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(withFormat ? { ...base, response_format: { type: "json_object" } } : base),
    });

  let res = await send(true);
  if (res.status === 400) res = await send(false);
  if (!res.ok) throw new Error(`xAI ${res.status}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = body.choices?.[0]?.message?.content ?? "";
  return extractJson(content);
}

function cleanInput(input: AnalyzeInput): AnalyzeInput {
  const image =
    input.image && input.image.startsWith("data:image/jpeg;base64,") ? input.image : null;
  return {
    ...input,
    age: input.age.trim(),
    sex: input.sex.trim(),
    height: input.height.trim(),
    weight: input.weight.trim(),
    feel: {
      ...input.feel,
      sleepHours: Math.round(input.feel.sleepHours * 2) / 2,
      energy: Math.round(input.feel.energy),
      soreness: Math.round(input.feel.soreness),
      stress: Math.round(input.feel.stress),
      hydration: Math.round(input.feel.hydration),
      note: input.feel.note.trim(),
    },
    image,
  };
}

async function composeNarrative(
  input: AnalyzeInput,
  signals: ReturnType<typeof scoreSignals>,
  allowModel: boolean,
) {
  const fallback = localNarrative(input.goal, input.feel, signals);
  const apiKey = process.env.XAI_API_KEY;
  if (!allowModel || !apiKey) return { narrative: fallback, source: "signals" as const };
  try {
    const raw = await callGrok(input, signals, apiKey);
    return {
      narrative: mergeNarrative(raw, fallback, Boolean(input.image)),
      source: "grok" as const,
    };
  } catch {
    return { narrative: fallback, source: "signals" as const };
  }
}

export const getHome = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<HomeData> => {
    const sql = await getSql();
    const userId = context.userId;
    const profiles = await sql<{
      goal: string;
      age_range: string;
      sex: string;
      height_text: string;
      weight_text: string;
      activity: string;
    }>`
      select goal, age_range, sex, height_text, weight_text, activity
      from profiles
      where user_id = ${userId}
    `;
    const rows = await sql<CheckinRow>`
      select id, created_at, goal, fatigue, hydration, posture, recovery, readiness, delta,
        summary, suggestions, diet_focus, meals, training_note, session_json, recovery_note,
        supplies, camera_note, self_report, used_camera, actions_done, source
      from checkins
      where user_id = ${userId}
      order by created_at desc
      limit 60
    `;
    const profileRow = profiles[0];
    const profile: Profile | null = profileRow
      ? {
          goal: profileRow.goal,
          age: profileRow.age_range,
          sex: profileRow.sex,
          height: profileRow.height_text,
          weight: profileRow.weight_text,
          activity: profileRow.activity,
        }
      : null;
    const membership = await readMembership(userId);
    const history = membership.plus
      ? rows
      : rows.filter((row) => Date.now() - new Date(iso(row.created_at)).getTime() <= 7 * 86400000);
    return { profile, checkins: history.map(mapRow), membership };
  });

export const analyzeCheckIn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown): AnalyzeInput => {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) throw new Error("Check-in looks incomplete.");
    return cleanInput(parsed.data);
  })
  .handler(async ({ context, data }): Promise<Checkin> => {
    const sql = await getSql();
    const userId = context.userId;
    const recent = await sql<{ id: string; created_at: unknown }>`
      select id, created_at from checkins
      where user_id = ${userId}
      order by created_at desc
      limit 1
    `;
    const previous = recent[0];
    if (previous) {
      const age = Date.now() - new Date(iso(previous.created_at)).getTime();
      if (age >= 0 && age < 12_000) {
        const rows = await sql<CheckinRow>`
          select id, created_at, goal, fatigue, hydration, posture, recovery, readiness, delta,
            summary, suggestions, diet_focus, meals, training_note, session_json, recovery_note,
            supplies, camera_note, self_report, used_camera, actions_done, source
          from checkins
          where id = ${previous.id} and user_id = ${userId}
        `;
        if (rows[0]) return mapRow(rows[0]);
      }
    }

    const membership = await readMembership(userId);
    let modelInput = data;
    if (!membership.plus) {
      if (membership.checkinsUsed >= FREE_MONTHLY_CHECKINS) {
        throw new Error("Free includes 4 check-ins a month. Plus keeps the mirror open every day.");
      }
      modelInput = { ...data, image: null };
    }

    const signals = scoreSignals(modelInput.goal, modelInput.feel);
    const { narrative, source } = await composeNarrative(modelInput, signals, membership.plus);
    const prior = await sql<{ readiness: number }>`
      select readiness from checkins
      where user_id = ${userId}
      order by created_at desc
      limit 1
    `;
    const delta = prior[0] ? signals.readiness - Number(prior[0].readiness) : null;
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const actions = narrative.suggestions.map(() => false);

    await sql`
      insert into profiles (user_id, goal, age_range, sex, height_text, weight_text, activity, disclaimer_at, updated_at)
      values (
        ${userId},
        ${data.goal},
        ${data.age},
        ${data.sex},
        ${data.height},
        ${data.weight},
        ${data.activity},
        now(),
        now()
      )
      on conflict (user_id) do update set
        goal = excluded.goal,
        age_range = excluded.age_range,
        sex = excluded.sex,
        height_text = excluded.height_text,
        weight_text = excluded.weight_text,
        activity = excluded.activity,
        disclaimer_at = coalesce(profiles.disclaimer_at, excluded.disclaimer_at),
        updated_at = now()
    `;

    await sql`
      insert into checkins (
        id, user_id, created_at, goal, fatigue, hydration, posture, recovery, readiness, delta,
        summary, suggestions, diet_focus, meals, training_note, session_json, recovery_note,
        supplies, camera_note, self_report, used_camera, actions_done, source
      ) values (
        ${id},
        ${userId},
        ${createdAt},
        ${data.goal},
        ${signals.fatigue},
        ${signals.hydration},
        ${signals.posture},
        ${signals.recovery},
        ${signals.readiness},
        ${delta},
        ${narrative.summary},
        ${JSON.stringify(narrative.suggestions)},
        ${narrative.dietFocus},
        ${JSON.stringify(narrative.meals)},
        ${narrative.trainingNote},
        ${JSON.stringify(narrative.session)},
        ${narrative.recoveryNote},
        ${JSON.stringify(narrative.supplies)},
        ${narrative.cameraNote},
        ${JSON.stringify(data.feel)},
        ${Boolean(modelInput.image)},
        ${JSON.stringify(actions)},
        ${source}
      )
    `;

    return toCheckin(id, createdAt, modelInput, signals, narrative, delta, source);
  });

function toCheckin(
  id: string,
  createdAt: string,
  data: AnalyzeInput,
  signals: ReturnType<typeof scoreSignals>,
  narrative: Narrative,
  delta: number | null,
  source: "grok" | "signals",
): Checkin {
  return {
    id,
    createdAt,
    goal: data.goal,
    fatigue: signals.fatigue,
    hydration: signals.hydration,
    posture: signals.posture,
    recovery: signals.recovery,
    readiness: signals.readiness,
    delta,
    summary: narrative.summary,
    suggestions: narrative.suggestions,
    dietFocus: narrative.dietFocus,
    meals: narrative.meals,
    trainingNote: narrative.trainingNote,
    session: narrative.session,
    recoveryNote: narrative.recoveryNote,
    supplies: narrative.supplies,
    cameraNote: narrative.cameraNote,
    selfReport: data.feel,
    usedCamera: Boolean(data.image),
    actionsDone: narrative.suggestions.map(() => false),
    source,
  };
}

export const setAction = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const parsed = actionSchema.safeParse(input);
    if (!parsed.success) throw new Error("Couldn't update that step.");
    return parsed.data;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<{ suggestions: unknown; actions_done: unknown }>`
      select suggestions, actions_done from checkins
      where id = ${data.id} and user_id = ${context.userId}
    `;
    const row = rows[0];
    if (!row) throw new Error("That check-in isn't yours.");
    const suggestions = parseJson<string[]>(row.suggestions, []);
    if (data.index >= suggestions.length) throw new Error("That step isn't on this plan.");
    const actions = suggestions.map((_, index) => Boolean(parseJson<boolean[]>(row.actions_done, [])[index]));
    actions[data.index] = data.done;
    await sql`
      update checkins
      set actions_done = ${JSON.stringify(actions)}
      where id = ${data.id} and user_id = ${context.userId}
    `;
    return { actionsDone: actions };
  });

export const speakNote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) throw new Error("Missing check-in.");
    return parsed.data;
  })
  .handler(async ({ context, data }): Promise<{ ok: true; audioBase64: string; mime: string } | { ok: false; error: string }> => {
    const membership = await readMembership(context.userId);
    if (!membership.plus) return { ok: false, error: "Voice notes are part of Plus." };
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) return { ok: false, error: "Voice isn't available right now." };
    const sql = await getSql();
    const rows = await sql<{ summary: string }>`
      select summary from checkins
      where id = ${data.id} and user_id = ${context.userId}
    `;
    const summary = rows[0]?.summary?.slice(0, 320);
    if (!summary) return { ok: false, error: "That note isn't available." };
    try {
      const res = await fetch("https://api.x.ai/v1/tts", {
        method: "POST",
        signal: AbortSignal.timeout(20_000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ text: summary, voice_id: "eve", language: "en" }),
      });
      if (!res.ok) return { ok: false, error: "Voice isn't available right now." };
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 80 || buf.length > 2_000_000) {
        return { ok: false, error: "Voice isn't available right now." };
      }
      return { ok: true, audioBase64: buf.toString("base64"), mime: "audio/mpeg" };
    } catch {
      return { ok: false, error: "Voice isn't available right now." };
    }
  });

export type { Activity, Goal };
