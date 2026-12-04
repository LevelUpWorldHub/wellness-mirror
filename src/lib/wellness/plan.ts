import type {
  Goal,
  Meal,
  Narrative,
  SelfReport,
  SessionPlan,
  Signals,
} from "@/lib/wellness/types";

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function scoreSignals(goal: Goal, feel: SelfReport): Signals {
  const sleep = feel.sleepHours;
  const sleepPts = sleep >= 7 && sleep <= 9 ? 96 : sleep >= 6.5 ? 80 : sleep >= 5.5 ? 62 : sleep >= 4.5 ? 45 : 28;
  const energyPts = feel.energy * 10;
  const sorenessPts = (11 - feel.soreness) * 10;
  const stressPts = (11 - feel.stress) * 10;
  const hydroPts = feel.hydration * 10;

  let readiness = Math.round(
    sleepPts * 0.28 + energyPts * 0.26 + sorenessPts * 0.16 + stressPts * 0.14 + hydroPts * 0.16,
  );

  if (goal === "Build muscle" && feel.soreness >= 7) readiness -= 8;
  if (goal === "Train for endurance" && sleep < 6) readiness -= 6;
  if (goal === "Lose weight" && feel.energy <= 3) readiness -= 4;
  readiness = clamp(readiness, 8, 98);

  const fatigue: Signals["fatigue"] =
    feel.energy <= 3 || sleep < 6 ? "High" : feel.energy >= 7 && sleep >= 7 ? "Low" : "Moderate";
  const hydration: Signals["hydration"] =
    feel.hydration <= 3 ? "High" : feel.hydration >= 7 ? "Low" : "Moderate";
  const recovery: Signals["recovery"] = readiness >= 74 ? "Ready" : readiness >= 50 ? "Moderate" : "Low";

  return { readiness, fatigue, hydration, posture: feel.posture, recovery };
}

function sessionFor(goal: Goal, readiness: number): SessionPlan {
  if (readiness < 50) {
    return {
      title: "Easy circulation",
      minutes: 20,
      moves: [
        "10 minutes of easy walking, breathing through your nose",
        "5 minutes of hip and upper-back openers",
        "5 minutes lying down with your legs up, or just still",
      ],
    };
  }

  if (readiness < 74) {
    if (goal === "Build muscle") {
      return {
        title: "Moderate strength",
        minutes: 35,
        moves: [
          "Two pushes and two pulls, three sets, stopping two reps before failure",
          "A squat or hinge pattern, three sets of eight smooth reps",
          "Finish with a 5-minute easy walk",
        ],
      };
    }
    if (goal === "Train for endurance") {
      return {
        title: "Conversational miles",
        minutes: 35,
        moves: [
          "5 minutes very easy to warm in",
          "25 minutes where you can speak in full sentences",
          "5 minutes easy, then a few strides only if your legs feel quiet",
        ],
      };
    }
    if (goal === "Lose weight") {
      return {
        title: "Strength, then a walk",
        minutes: 35,
        moves: [
          "Squat, push, and row — three sets of eight at a weight you could lift again",
          "12 minutes of brisk walking",
          "Stop on time. Extra hunger from extra grinding is not the goal",
        ],
      };
    }
    return {
      title: "Useful middle",
      minutes: 30,
      moves: [
        "10 minutes of walking to arrive in your body",
        "A short strength circuit: squat, push, hinge, eight reps, three rounds",
        "5 minutes of slow breathing with a longer exhale",
      ],
    };
  }

  if (goal === "Build muscle") {
    return {
      title: "Main strength day",
      minutes: 45,
      moves: [
        "One main lift, four working sets, last set hard but clean",
        "Two assistance lifts, three sets of 8–12",
        "Leave one rep in reserve on the last set and write it down",
      ],
    };
  }
  if (goal === "Train for endurance") {
    return {
      title: "Quality endurance",
      minutes: 45,
      moves: [
        "10 minutes easy",
        "6 × 2 minutes a little quicker, with 90 seconds easy between",
        "8 minutes easy to close. No sprint finish",
      ],
    };
  }
  if (goal === "Lose weight") {
    return {
      title: "Full session, then stop",
      minutes: 40,
      moves: [
        "Strength first: squat, push, pull, hinge — three solid sets",
        "15 minutes of brisk walking or easy cycling",
        "Protein at the next meal, then you are done for the day",
      ],
    };
  }
  if (goal === "Improve recovery") {
    return {
      title: "Strong enough, then downshift",
      minutes: 30,
      moves: [
        "15 minutes of easy strength, nothing to failure",
        "10 minutes of walking outside if you can",
        "5 minutes of slow nasal breathing",
      ],
    };
  }
  return {
    title: "A clean training window",
    minutes: 40,
    moves: [
      "Warm up until your joints feel available, not just warm",
      "The main work of the day, stopped while the form is still good",
      "A short walk to close, then food and water",
    ],
  };
}

function mealsFor(goal: Goal, readiness: number): Meal[] {
  if (readiness < 50) {
    return [
      { name: "Yogurt, berries, and oats", why: "Protein and carbs that don't ask you to cook much." },
      { name: "Eggs, rice, and something green", why: "A warm plate for the middle of the day." },
      { name: "Fish or tofu with potatoes", why: "Dinner that supports sleep more than it stimulates." },
    ];
  }
  if (goal === "Build muscle") {
    return [
      { name: "Eggs, toast, and fruit", why: "A real breakfast so the session isn't running on coffee." },
      { name: "Chicken or beans, rice, and a big salad", why: "Protein plus the starch the work actually uses." },
      { name: "Salmon or lentils with potatoes", why: "Dinner that replaces what you lifted." },
    ];
  }
  if (goal === "Lose weight") {
    return [
      { name: "Greek yogurt and berries", why: "Protein first, so the morning isn't a hunt for snacks." },
      { name: "A large salad with chicken, tofu, or tuna, plus bread", why: "Volume on the plate, starch sized to the session." },
      { name: "Stir-fried vegetables and shrimp or eggs over a modest scoop of rice", why: "Satisfying, not a tiny sad plate." },
    ];
  }
  if (goal === "Train for endurance") {
    return [
      { name: "Oats with milk and a banana", why: "Carbs you can train on without a brick in your stomach." },
      { name: "Rice bowl with eggs or fish and vegetables", why: "Refills the session without a heavy sauce." },
      { name: "Pasta or potatoes with a palm of protein", why: "Dinner that sets up tomorrow's easy start." },
    ];
  }
  return [
    { name: "Fruit, yogurt, and a handful of nuts", why: "Breakfast you can finish before you negotiate." },
    { name: "A grain bowl with vegetables and eggs or beans", why: "One plate, enough protein, no project." },
    { name: "Soup or fish with potatoes and greens", why: "A calm dinner that doesn't need a recipe hunt." },
  ];
}

function suppliesFor(goal: Goal, feel: SelfReport): string[] {
  const items = ["Eggs or plain Greek yogurt", "Fruit you will actually eat"];
  if (feel.hydration <= 4) items.push("Citrus, and a pinch of salt in one glass of water");
  else items.push("A handful of nuts or cheese for the afternoon");
  if (goal === "Build muscle" || goal === "Train for endurance") items.push("Rice, oats, or potatoes");
  else if (goal === "Lose weight") items.push("A vegetable you can cook a lot of");
  else items.push("Leafy greens or a frozen vegetable bag");
  return items.slice(0, 4);
}

function suggestionsFor(goal: Goal, feel: SelfReport, signals: Signals): string[] {
  const lines: string[] = [];
  if (feel.sleepHours < 6.5) {
    lines.push("Tonight, dim the last half hour and get to bed about 30 minutes earlier than last night.");
  } else {
    lines.push("Keep tonight's bedtime within half an hour of last night so tomorrow doesn't slip.");
  }
  if (feel.hydration <= 4) {
    lines.push("Drink a full glass of water with your next meal, and another in the afternoon.");
  } else {
    lines.push("Sip water through the day instead of waiting until you feel dry.");
  }
  if (feel.soreness >= 7) {
    lines.push("Skip anything maximal. Move the sore spots gently and put the work on fresher muscles.");
  } else if (goal === "Build muscle") {
    lines.push("Do the hard sets early, before you start bargaining with the session.");
  } else if (goal === "Train for endurance") {
    lines.push("Stay conversational for most of the minutes. Finish knowing a little was left.");
  } else if (goal === "Lose weight") {
    lines.push("Build the plate around protein and vegetables, then add starch to match what you trained.");
  } else {
    lines.push("Walk for ten minutes after your largest meal. That counts.");
  }
  if (feel.stress >= 7) {
    lines.push("Five slow exhales before you start. If you still feel wired, make the session easier, not longer.");
  } else if (signals.recovery === "Ready") {
    lines.push("Stop the session on schedule. Tomorrow's readiness is part of today's plan.");
  } else {
    lines.push("Give the last ten minutes of the day to being off your phone. Recovery is on the plan.");
  }
  return lines.slice(0, 4);
}

export function localNarrative(goal: Goal, feel: SelfReport, signals: Signals): Narrative {
  const session = sessionFor(goal, signals.readiness);
  const summary =
    signals.recovery === "Low"
      ? "Today is a repair day. Keep the goal in view, and let the work be lighter than your ambition."
      : signals.recovery === "Ready"
        ? `You have a clean window for ${goal.toLowerCase()}. Use it, then stop while it still feels sharp.`
        : "There is enough in the tank for useful work, not a heroic one. Hit the middle and leave a little.";

  const dietFocus =
    feel.hydration <= 4
      ? "Eat simply, salt your food normally, and put a glass of water next to every meal."
      : goal === "Lose weight"
        ? "Protein and vegetables first, starch matched to the session, no tiny crash plates."
        : goal === "Build muscle"
          ? "Don't under-eat a training day. Protein at each meal, starch around the session."
          : "Regular meals, enough protein, and nothing that needs a new personality.";

  return {
    summary,
    suggestions: suggestionsFor(goal, feel, signals),
    dietFocus,
    meals: mealsFor(goal, signals.readiness),
    trainingNote: `${session.title} — about ${session.minutes} minutes. If the first few minutes feel worse than the numbers, shorten it.`,
    session,
    recoveryNote:
      feel.sleepHours < 6.5
        ? "The highest-leverage recovery tool today is an earlier night, not another supplement."
        : signals.recovery === "Ready"
          ? "You don't need to add recovery theater. Train, eat, and protect the evening."
          : "A walk, a normal dinner, and a quieter last hour will do more than grinding extra work.",
    supplies: suppliesFor(goal, feel),
    cameraNote: null,
  };
}

function asText(value: unknown, max: number, fallback: string) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, max);
}

function asMeals(value: unknown, fallback: Meal[]): Meal[] {
  if (!Array.isArray(value)) return fallback;
  const meals = value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const name = asText(row.name, 80, "");
      const why = asText(row.why, 160, "");
      if (!name || !why) return null;
      return { name, why };
    })
    .filter((meal): meal is Meal => meal !== null);
  if (meals.length < 3) return fallback;
  return meals.slice(0, 3);
}

function asSession(value: unknown, fallback: SessionPlan): SessionPlan {
  if (!value || typeof value !== "object") return fallback;
  const row = value as Record<string, unknown>;
  const title = asText(row.title, 60, "");
  const minutes = typeof row.minutes === "number" && Number.isFinite(row.minutes) ? Math.round(row.minutes) : fallback.minutes;
  const moves = Array.isArray(row.moves)
    ? row.moves.map((move) => asText(move, 140, "")).filter(Boolean).slice(0, 5)
    : [];
  if (!title || moves.length < 3) return fallback;
  return { title, minutes: clamp(minutes, 10, 70), moves };
}

function asList(value: unknown, fallback: string[], min: number, max: number, itemMax: number) {
  if (!Array.isArray(value)) return fallback;
  const items = value.map((item) => asText(item, itemMax, "")).filter(Boolean);
  if (items.length < min) return fallback;
  return items.slice(0, max);
}

export function mergeNarrative(raw: unknown, fallback: Narrative, allowCamera: boolean): Narrative {
  if (!raw || typeof raw !== "object") return fallback;
  const row = raw as Record<string, unknown>;
  const camera = allowCamera ? asText(row.cameraNote, 200, "") : "";
  return {
    summary: asText(row.summary, 280, fallback.summary),
    suggestions: asList(row.suggestions, fallback.suggestions, 4, 4, 180),
    dietFocus: asText(row.dietFocus, 220, fallback.dietFocus),
    meals: asMeals(row.meals, fallback.meals),
    trainingNote: asText(row.trainingNote, 240, fallback.trainingNote),
    session: asSession(row.session, fallback.session),
    recoveryNote: asText(row.recoveryNote, 240, fallback.recoveryNote),
    supplies: asList(row.supplies, fallback.supplies, 2, 4, 80),
    cameraNote: camera || null,
  };
}
