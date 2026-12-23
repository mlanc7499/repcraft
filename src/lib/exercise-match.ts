/**
 * Links exercise names from other apps (e.g. a Hevy export) to entries in the built-in library,
 * so imported exercises get the library's pictures, instructions and muscle groups.
 *
 * Matching is deliberately conservative: a wrong link would mix two different exercises' history,
 * which is worse than leaving an exercise as custom. There are three steps:
 * 1. a hand-checked list of names whose library equivalent is known;
 * 2. fuzzy matching on words, accepted only when one candidate clearly wins and the equipment agrees;
 * 3. a type check: the library entry must log the same kind of data as the imported sets
 *    (if it doesn't, the exercise stays custom but borrows the entry's pictures and details).
 */
import type { Exercise, ExerciseType } from "./types";
import { normalizeName } from "./repo";

/** Normalised name → library id. Checked by hand against the library's descriptions and pictures. */
export const KNOWN_EQUIVALENTS: Record<string, string> = {
  "butterfly pec deck": "Butterfly",
  "pec deck": "Butterfly",
  "chest press machine": "Leverage_Chest_Press",
  "chest supported incline row dumbbell": "Dumbbell_Incline_Row",
  "ez bar biceps curl": "EZ-Bar_Curl",
  "ez bar curl": "EZ-Bar_Curl",
  "bicep curl cable": "Standing_Biceps_Cable_Curl",
  "hammer curl cable": "Cable_Hammer_Curls_-_Rope_Attachment",
  "single arm cable row": "Seated_One-arm_Cable_Pulley_Rows",
  "single arm triceps pushdown cable": "Cable_One_Arm_Tricep_Extension",
  "skullcrusher dumbbell": "Lying_Dumbbell_Tricep_Extension",
  "seated incline curl dumbbell": "Incline_Dumbbell_Curl",
  "leg press horizontal machine": "Leg_Press",
  "seated palms up wrist curl": "Seated_Dumbbell_Palms-Up_Wrist_Curl",
  "stair machine": "Stairmaster",
  "stair machine floors": "Stairmaster",
  "stair machine steps": "Stairmaster",
  "pull up assisted": "Pullups",
  "chin up assisted": "Chin-Up",
};

const SYNONYMS: [RegExp, string][] = [
  [/\bpull ?downs?\b/g, "pulldown"], [/\bpush ?downs?\b/g, "pushdown"], [/\bpull ?ups?\b/g, "pullup"],
  [/\bpush ?ups?\b/g, "pushup"], [/\bchin ?ups?\b/g, "chinup"], [/\bsit ?ups?\b/g, "situp"],
  [/\bskull ?crushers?\b/g, "skullcrusher"], [/\be ?z\b( curl)?( bar)?/g, "ez"], [/\bsmith machine\b/g, "smith"],
  [/\bpec deck\b/g, "fly machine"], [/\bbutterfly\b/g, "fly"], [/\bfly(e)?s\b/g, "fly"], [/\bdelts?\b/g, "deltoid"],
  [/\bdumbbells?\b/g, "dumbbell"], [/\bbiceps?\b/g, "bicep"], [/\btriceps?\b/g, "tricep"], [/\bdips?\b/g, "dip"],
  [/\bcurls?\b/g, "curl"], [/\braises?\b/g, "raise"], [/\brows?\b/g, "row"], [/\bpresses\b/g, "press"],
  [/\bextensions?\b/g, "extension"], [/\b(single|one) arm\b/g, "onearm"], [/\bstair (machine|climber|stepper)\b/g, "stairmaster"],
];
const STOP = new Set(["the", "with", "and", "a", "to", "on", "of"]);
const EQUIPMENT_WORDS: Record<string, string> = {
  barbell: "Barbell", dumbbell: "Dumbbell", cable: "Cable", machine: "Machine", smith: "Machine",
  kettlebell: "Kettlebell", band: "Band", ez: "EZ Bar",
};

function words(s: string) {
  let t = s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ");
  for (const [re, v] of SYNONYMS) t = t.replace(re, v);
  return t.split(/\s+/).filter((w) => w && !STOP.has(w));
}

interface Parsed { words: Set<string>; equipment: string | null }
function parse(name: string): Parsed {
  const all = words(name);
  return { words: new Set(all), equipment: all.map((w) => EQUIPMENT_WORDS[w]).find(Boolean) ?? null };
}

function similarity(a: Parsed, b: Parsed) {
  let shared = 0;
  for (const w of a.words) if (b.words.has(w)) shared++;
  const s = shared / new Set([...a.words, ...b.words]).size;
  if (a.equipment && b.equipment && a.equipment !== b.equipment) return s - 0.35;
  return s;
}

const FUZZY_MIN = 0.75;
const FUZZY_MARGIN = 0.1;

export interface LibraryIndex { entries: { ex: Exercise; names: Parsed[] }[]; byId: Map<string, Exercise> }

export function buildLibraryIndex(exercises: Exercise[]): LibraryIndex {
  const lib = exercises.filter((e) => !e.custom);
  return {
    entries: lib.map((ex) => ({ ex, names: [ex.name, ...(ex.aliases ?? [])].map(parse) })),
    byId: new Map(lib.map((e) => [e.id, e])),
  };
}

/** The library entry that is the same exercise as `name`, or null when none is clear enough. */
export function findLibraryEquivalent(name: string, index: LibraryIndex): Exercise | null {
  const known = KNOWN_EQUIVALENTS[normalizeName(name)];
  if (known) return index.byId.get(known) ?? null;
  const p = parse(name);
  if (p.words.size === 0) return null;
  const ranked = index.entries
    .map((e) => ({ ex: e.ex, score: Math.max(...e.names.map((n) => similarity(p, n))) }))
    .sort((a, b) => b.score - a.score);
  const [best, second] = ranked;
  if (!best || best.score < FUZZY_MIN) return null;
  if (second && best.score - second.score < FUZZY_MARGIN) return null; // two plausible answers: don't guess
  // If the imported name names equipment, the entry must use the same equipment.
  if (p.equipment && best.ex.equipment !== p.equipment && !(p.equipment === "Machine" && best.ex.equipment === "Machine")) return null;
  return best.ex;
}

/** Whether sets of the inferred type can be shown and analysed correctly under the library entry's type. */
export function typesCompatible(inferred: ExerciseType, library: ExerciseType) {
  if (inferred === library) return true;
  if (inferred === "reps_only") return library === "weight_reps" || library === "weighted_bodyweight";
  if (inferred === "weight_reps") return library === "weighted_bodyweight";
  if (inferred === "duration") return library === "distance_duration" || library === "weight_duration";
  return false;
}

export type Resolution =
  | { kind: "link"; to: Exercise }
  | { kind: "borrow"; from: Exercise }
  | { kind: "none" };

/** What to do with an imported exercise that has no exact name match. */
export function resolveImported(name: string, inferred: ExerciseType, index: LibraryIndex): Resolution {
  const eq = findLibraryEquivalent(name, index);
  if (!eq) return { kind: "none" };
  return typesCompatible(inferred, eq.type) ? { kind: "link", to: eq } : { kind: "borrow", from: eq };
}

/** Copies an entry's pictures and details onto a custom exercise that keeps its own name and type. */
export function borrowDetails(custom: Exercise, from: Exercise): Exercise {
  return {
    ...custom,
    images: custom.images?.length ? custom.images : from.images,
    instructions: custom.instructions?.length ? custom.instructions : from.instructions,
    primaryMuscle: custom.primaryMuscle === "Other" ? from.primaryMuscle : custom.primaryMuscle,
    secondaryMuscles: custom.secondaryMuscles?.length ? custom.secondaryMuscles : from.secondaryMuscles,
    equipment: custom.equipment === "Other" ? from.equipment : custom.equipment,
    updatedAt: Date.now(),
  };
}

/** Muscles for common exercises the library has no entry for (checked by hand). */
const MUSCLE_RULES: [RegExp, string, string[]][] = [
  [/\bdead ?hang\b|\bbar hang\b/, "Forearms", ["Lats", "Shoulders"]],
  [/\bforearm\b|\bwrist\b|\bgrip\b|\bfarmer/, "Forearms", []],
  [/\blateral raise\b|\bside raise\b/, "Shoulders", []],
  [/\brear delt\b|\breverse fly\b|\bface pull\b/, "Shoulders", ["Upper Back"]],
  [/\bshoulder press\b|\boverhead press\b|\bmilitary press\b/, "Shoulders", ["Triceps"]],
  [/\bcurl\b/, "Biceps", ["Forearms"]],
  [/\btriceps?\b|\bpushdown\b|\bskull ?crusher\b/, "Triceps", []],
  [/\bchest\b|\bbench press\b|\bpec\b|\bfly\b|\bflye\b/, "Chest", ["Triceps", "Shoulders"]],
  [/\bpulldown\b|\bpull ?up\b|\bchin ?up\b/, "Lats", ["Biceps"]],
  [/\brow\b/, "Upper Back", ["Lats", "Biceps"]],
  [/\bleg curl\b|\bhamstring\b|\brdl\b|\bromanian\b/, "Hamstrings", ["Glutes"]],
  [/\bhip thrust\b|\bglute\b|\bkickback\b/, "Glutes", ["Hamstrings"]],
  [/\bleg extension\b|\bsquat\b|\bleg press\b|\blunge\b|\bsplit squat\b/, "Quadriceps", ["Glutes"]],
  [/\bcalf\b|\bcalves\b/, "Calves", []],
  [/\bcrunch\b|\bplank\b|\babs?\b|\bsit ?up\b|\bleg raise\b|\btwist\b/, "Abdominals", []],
  [/\bshrug\b/, "Traps", []],
  [/\bstair\b|\btreadmill\b|\bbike\b|\bcycling\b|\belliptical\b|\brow(ing)? machine\b|\brun\b|\bwalk\b/, "Cardio", []],
];

/**
 * Muscles for a custom exercise saved as "Other": the matching library entry's if there is one,
 * otherwise a hand-checked rule based on the name. Null when the name gives no clear answer.
 */
export function guessMuscles(name: string, index: LibraryIndex): { primaryMuscle: string; secondaryMuscles: string[] } | null {
  const eq = findLibraryEquivalent(name, index);
  if (eq && eq.primaryMuscle !== "Other") return { primaryMuscle: eq.primaryMuscle, secondaryMuscles: eq.secondaryMuscles };
  const n = name.toLowerCase().replace(/[()]/g, " ");
  for (const [re, primaryMuscle, secondaryMuscles] of MUSCLE_RULES) if (re.test(n)) return { primaryMuscle, secondaryMuscles };
  return null;
}
