// Builds src/data/exercises.json from the public-domain free-exercise-db
// (https://github.com/yuhonas/free-exercise-db, released under The Unlicense).
// Usage: node scripts/build-exercises.mjs [path-to-exercises.json]
// Without an argument the dataset is downloaded from GitHub.
import fs from "node:fs";
import path from "node:path";

const SRC_URL = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json";

const MUSCLES = {
  abdominals: "Abdominals", abductors: "Abductors", adductors: "Adductors", biceps: "Biceps",
  calves: "Calves", chest: "Chest", forearms: "Forearms", glutes: "Glutes", hamstrings: "Hamstrings",
  lats: "Lats", "lower back": "Lower Back", "middle back": "Upper Back", neck: "Neck",
  quadriceps: "Quadriceps", shoulders: "Shoulders", traps: "Traps", triceps: "Triceps",
};

const EQUIPMENT = {
  "body only": "None", barbell: "Barbell", dumbbell: "Dumbbell", cable: "Cable", machine: "Machine",
  kettlebells: "Kettlebell", bands: "Band", "medicine ball": "Medicine Ball", "exercise ball": "Exercise Ball",
  "foam roll": "Foam Roller", "e-z curl bar": "EZ Bar", other: "Other",
};

// Clean, conventional names for the most common lifts. The source name is kept as an alias,
// and extra aliases help match exercise titles in imported CSV files (e.g. a Hevy export).
const OVERRIDES = {
  "Barbell_Bench_Press_-_Medium_Grip": { name: "Bench Press (Barbell)", aliases: ["Bench Press", "Flat Bench Press"] },
  Dumbbell_Bench_Press: { name: "Bench Press (Dumbbell)" },
  "Barbell_Incline_Bench_Press_-_Medium_Grip": { name: "Incline Bench Press (Barbell)" },
  Incline_Dumbbell_Press: { name: "Incline Bench Press (Dumbbell)" },
  "Close-Grip_Barbell_Bench_Press": { name: "Close Grip Bench Press (Barbell)" },
  Barbell_Squat: { name: "Squat (Barbell)", aliases: ["Back Squat", "Squat"] },
  Front_Barbell_Squat: { name: "Front Squat (Barbell)" },
  Goblet_Squat: { name: "Goblet Squat", equipment: "Kettlebell" },
  Hack_Squat: { name: "Hack Squat (Machine)" },
  Barbell_Deadlift: { name: "Deadlift (Barbell)", aliases: ["Deadlift", "Conventional Deadlift"] },
  Romanian_Deadlift: { name: "Romanian Deadlift (Barbell)", aliases: ["RDL"] },
  "Stiff-Legged_Barbell_Deadlift": { name: "Stiff Leg Deadlift (Barbell)" },
  Standing_Military_Press: { name: "Overhead Press (Barbell)", aliases: ["OHP", "Military Press", "Strict Press"] },
  Seated_Dumbbell_Press: { name: "Seated Shoulder Press (Dumbbell)" },
  Dumbbell_Shoulder_Press: { name: "Shoulder Press (Dumbbell)" },
  Arnold_Dumbbell_Press: { name: "Arnold Press (Dumbbell)" },
  Bent_Over_Barbell_Row: { name: "Bent Over Row (Barbell)", aliases: ["Barbell Row"] },
  "One-Arm_Dumbbell_Row": { name: "Dumbbell Row", aliases: ["Single Arm Dumbbell Row"] },
  Seated_Cable_Rows: { name: "Seated Cable Row", aliases: ["Seated Row (Cable)"] },
  "T-Bar_Row_with_Handle": { name: "T-Bar Row" },
  Pullups: { name: "Pull Up", aliases: ["Pull-Up", "Pullup", "Pull Up (Weighted)"], type: "weighted_bodyweight" },
  "Chin-Up": { name: "Chin Up", aliases: ["Chin-Up", "Chin Up (Weighted)"], type: "weighted_bodyweight" },
  "Wide-Grip_Lat_Pulldown": { name: "Lat Pulldown (Cable)", aliases: ["Lat Pulldown"] },
  Barbell_Curl: { name: "Bicep Curl (Barbell)", aliases: ["Barbell Curl"] },
  Dumbbell_Bicep_Curl: { name: "Bicep Curl (Dumbbell)", aliases: ["Dumbbell Curl"] },
  Hammer_Curls: { name: "Hammer Curl (Dumbbell)", aliases: ["Hammer Curl"] },
  Preacher_Curl: { name: "Preacher Curl (Barbell)" },
  Triceps_Pushdown: { name: "Triceps Pushdown", aliases: ["Tricep Pushdown"] },
  "Triceps_Pushdown_-_Rope_Attachment": { name: "Triceps Rope Pushdown", aliases: ["Rope Pushdown"] },
  Cable_Rope_Overhead_Triceps_Extension: { name: "Overhead Triceps Extension (Cable)" },
  Lying_Triceps_Press: { name: "Skullcrusher (EZ Bar)", aliases: ["Skullcrusher", "Lying Triceps Extension"] },
  "Dips_-_Triceps_Version": { name: "Triceps Dip", aliases: ["Dips", "Triceps Dip (Weighted)"], type: "weighted_bodyweight" },
  "Dips_-_Chest_Version": { name: "Chest Dip", aliases: ["Chest Dip (Weighted)"], type: "weighted_bodyweight" },
  Leg_Press: { name: "Leg Press (Machine)", aliases: ["Leg Press"] },
  Leg_Extensions: { name: "Leg Extension (Machine)", aliases: ["Leg Extension"] },
  Lying_Leg_Curls: { name: "Lying Leg Curl (Machine)", aliases: ["Lying Leg Curl"] },
  Seated_Leg_Curl: { name: "Seated Leg Curl (Machine)", aliases: ["Seated Leg Curl"] },
  Standing_Calf_Raises: { name: "Standing Calf Raise (Machine)", aliases: ["Calf Raise"] },
  Seated_Calf_Raise: { name: "Seated Calf Raise (Machine)" },
  Plank: { name: "Plank", type: "duration" },
  Crunches: { name: "Crunch", aliases: ["Crunches"] },
  Cable_Crunch: { name: "Cable Crunch" },
  Hanging_Leg_Raise: { name: "Hanging Leg Raise" },
  Russian_Twist: { name: "Russian Twist" },
  Ab_Roller: { name: "Ab Wheel", aliases: ["Ab Roller"] },
  Side_Lateral_Raise: { name: "Lateral Raise (Dumbbell)", aliases: ["Lateral Raise", "Side Lateral Raise"] },
  Face_Pull: { name: "Face Pull (Cable)", aliases: ["Face Pull"] },
  Reverse_Flyes: { name: "Rear Delt Reverse Fly (Dumbbell)", aliases: ["Reverse Fly"] },
  Barbell_Hip_Thrust: { name: "Hip Thrust (Barbell)", aliases: ["Hip Thrust"] },
  Barbell_Glute_Bridge: { name: "Glute Bridge (Barbell)" },
  Dumbbell_Flyes: { name: "Chest Fly (Dumbbell)", aliases: ["Dumbbell Fly"] },
  Cable_Crossover: { name: "Cable Crossover", aliases: ["Cable Fly"] },
  Pushups: { name: "Push Up", aliases: ["Push-Up", "Pushup", "Push Ups"] },
  Barbell_Shrug: { name: "Shrug (Barbell)" },
  Barbell_Walking_Lunge: { name: "Walking Lunge (Barbell)" },
  Dumbbell_Lunges: { name: "Lunge (Dumbbell)", aliases: ["Lunge", "Dumbbell Lunge"] },
  Power_Clean: { name: "Power Clean" },
  "One-Arm_Kettlebell_Swings": { name: "Kettlebell Swing (One Arm)" },
  Running_Treadmill: { name: "Treadmill Run", aliases: ["Running (Treadmill)", "Treadmill"] },
  Running_Outdoor: { name: "Running", aliases: ["Run", "Outdoor Run"] },
  Bicycling_Stationary: { name: "Cycling (Stationary)", aliases: ["Stationary Bike", "Spinning"] },
  Rowing_Stationary: { name: "Rowing Machine", aliases: ["Rowing (Machine)", "Rower"] },
  Elliptical_Trainer: { name: "Elliptical Trainer", aliases: ["Elliptical"] },
  Walking_Treadmill: { name: "Treadmill Walk", aliases: ["Walking"] },
};

function inferType(x) {
  const n = x.name.toLowerCase();
  if (x.category === "cardio") return "distance_duration";
  if (x.category === "stretching") return "duration";
  if (/\b(plank|hold|wall sit|hang)\b/.test(n) && !/hang clean|hang snatch|hanging leg/.test(n)) return "duration";
  if (x.equipment === "body only" && ["strength", "plyometrics"].includes(x.category)) return "reps_only";
  return "weight_reps";
}

const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

async function main() {
  const arg = process.argv[2];
  const raw = arg ? JSON.parse(fs.readFileSync(arg, "utf8")) : await (await fetch(SRC_URL)).json();
  const out = raw.map((x) => {
    const o = OVERRIDES[x.id] || {};
    const name = o.name || x.name;
    const aliases = [...new Set([...(o.aliases || []), ...(o.name ? [x.name] : [])])];
    return {
      id: x.id,
      name,
      aliases,
      primaryMuscle: MUSCLES[x.primaryMuscles[0]] || titleCase(x.primaryMuscles[0] || "Other"),
      secondaryMuscles: x.secondaryMuscles.map((m) => MUSCLES[m] || titleCase(m)),
      equipment: o.equipment || EQUIPMENT[x.equipment] || "None",
      type: o.type || inferType(x),
      category: titleCase(x.category),
      mechanic: x.mechanic || null,
      level: x.level,
      instructions: x.instructions,
      images: x.images,
      popular: Boolean(OVERRIDES[x.id]),
    };
  });
  out.sort((a, b) => a.name.localeCompare(b.name));
  const dest = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "src", "data", "exercises.json");
  fs.writeFileSync(dest, JSON.stringify(out));
  console.log(`Wrote ${out.length} exercises to ${dest}`);
  const missing = Object.keys(OVERRIDES).filter((id) => !raw.find((x) => x.id === id));
  if (missing.length) console.warn("Override ids not found:", missing);
}

main();
