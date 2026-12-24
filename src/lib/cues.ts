/**
 * Short form cues, written for Repcraft. Matched to an exercise by its name (most specific rule
 * first), then by muscle as a fallback. One cue per exercise; null when nothing fits well.
 */
import type { Exercise } from "./types";

const RULES: [RegExp, string][] = [
  [/calf/i, "Full stretch at the bottom, pause, then rise as high as you can."],
  [/wrist|forearm/i, "Slow reps through the full range. Stop before it gets painful."],
  [/rear delt|reverse fly|reverse pec/i, "Arms wide and long. Move from the shoulders, not by pinching your back."],
  [/close.?grip (bench|press)/i, "Hands just inside shoulder width, elbows tucked. Lower to the bottom of your chest."],
  [/swing/i, "It's a hinge, not a squat. Snap your hips forward and let the bell float."],
  [/clean|snatch/i, "Bar close to your body. Jump with your hips, then pull yourself under."],
  [/ab wheel|rollout/i, "Ribs down, glutes tight. Go only as far as you can without your lower back sagging."],
  [/russian twist/i, "Lean back with a long spine. Turn from your ribs, not just your arms."],
  [/upright row/i, "Hands shoulder-width, lead with the elbows. Stop at chest height."],
  [/hip thrust|glute bridge/i, "Chin tucked, ribs down. Drive through your heels and pause with hips locked out."],
  [/romanian|rdl|stiff.?leg/i, "Soft knees, push your hips back. Bar stays on your legs; stop when your hamstrings stop you."],
  [/deadlift/i, "Bar over mid-foot, lats tight. Push the floor away, then lock hips and knees together."],
  [/front squat/i, "Elbows high, chest up. Sit straight down between your heels."],
  [/hack squat|leg press/i, "Feet flat, lower until just before your hips curl. Don't lock your knees hard at the top."],
  [/split squat|lunge|step.?up/i, "Most weight on the front foot. Lower straight down, knee tracking over your toes."],
  [/goblet squat|squat/i, "Brace before you descend. Knees out over toes, keep the whole foot planted."],
  [/leg extension/i, "Squeeze at the top for a second. Lower slowly, don't let the stack bounce."],
  [/leg curl/i, "Hips pinned to the pad. Curl hard, lower under control."],
  [/abductor|adductor/i, "Slow and controlled. Pause at the widest point."],
  [/kickback/i, "Hips square, move only from the hip. Squeeze at the end, no swinging."],
  [/incline.*(press|bench)|(press|bench).*incline/i, "Shoulder blades pinned back and down. Lower to your upper chest, elbows slightly tucked."],
  [/bench press|chest press|floor press/i, "Shoulder blades back and down, feet planted. Touch low on the chest, press back over the shoulders."],
  [/push.?up/i, "Body in one straight line. Chest to the floor, elbows about 45 degrees out."],
  [/dip/i, "Lean slightly forward, shoulders down. Lower until your upper arm is about level."],
  [/fly|flye|pec deck|crossover/i, "Slight bend in the elbows, fixed. Think about hugging a tree, then squeeze."],
  [/pull.?up|chin.?up/i, "Start from a dead hang, pull your chest to the bar. Lower all the way down."],
  [/pulldown/i, "Lean back slightly. Drive your elbows down to your back pockets, chest up to the bar."],
  [/pullover/i, "Arms long and slightly bent. Feel the stretch in your lats, pull from the armpits."],
  [/face pull/i, "Pull to your forehead, elbows high. Finish with your hands spread apart."],
  [/(row)/i, "Brace, then lead with the elbow. Pull to your hip and pause; let the shoulder blade move."],
  [/shrug/i, "Straight up toward your ears, hold a second. No rolling."],
  [/lateral raise|side raise/i, "Lead with your elbows, slight lean forward. Raise to shoulder height, lower slowly."],
  [/front raise/i, "Lift to eye level without leaning back. Lower slowly."],
  [/(shoulder|overhead|military|arnold).*press|press.*(shoulder|overhead)/i, "Ribs down, glutes tight. Press up and slightly back so the weight finishes over your ears."],
  [/curl/i, "Elbows pinned at your sides. Curl up, squeeze, and lower slowly without swinging."],
  [/pushdown|pressdown/i, "Elbows glued to your ribs. Lock out fully and squeeze the back of the arm."],
  [/skull|lying triceps|french press/i, "Elbows stay pointed up. Lower behind your head for a deep stretch."],
  [/triceps|tricep extension|overhead extension/i, "Upper arm stays still. Full stretch, then lock out."],
  [/plank/i, "Squeeze glutes and pull ribs down. Straight line from head to heels."],
  [/crunch|sit.?up|ab roll|leg raise|knee raise/i, "Curl your spine, don't just swing your legs. Exhale hard at the top."],
  [/dead hang|hang/i, "Shoulders relaxed, grip tight. Breathe steadily."],
];

const BY_MUSCLE: Record<string, string> = {
  Chest: "Shoulder blades back, control the lowering.",
  Lats: "Drive with the elbows, full stretch each rep.",
  "Upper Back": "Pause with the squeeze, don't shrug.",
  Shoulders: "Ribs down, control both directions.",
  Biceps: "Elbows still, slow lowering.",
  Triceps: "Full lockout, upper arm still.",
  Quadriceps: "Full range you control, knees over toes.",
  Hamstrings: "Hips back, feel the stretch.",
  Glutes: "Squeeze at the top, ribs down.",
};

export function cueFor(ex: Pick<Exercise, "name" | "primaryMuscle" | "type"> | undefined): string | null {
  if (!ex) return null;
  if (["duration", "distance_duration", "floors_duration"].includes(ex.type) && !/plank|hang/i.test(ex.name)) return null;
  for (const [re, cue] of RULES) if (re.test(ex.name)) return cue;
  return BY_MUSCLE[ex.primaryMuscle] ?? null;
}
