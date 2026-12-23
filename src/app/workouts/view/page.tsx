"use client";
import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { ClipboardPlus, Copy, Ellipsis, HeartPulse, Pencil, RotateCcw, Share2, Trash2, Trophy, PartyPopper } from "lucide-react";
import { healthSentAt, sendToHealth } from "@/lib/health";
import { estimateCalories } from "@/lib/calories";
import { LocationCard } from "@/components/location";
import { getBodyDetails } from "@/lib/repo";
import { Flame } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle, Stat } from "@/components/ui/misc";
import { ActionSheet } from "@/components/ui/sheet";
import { useConfirm } from "@/components/ui/dialog";
import { ExerciseThumb } from "@/components/exercise/exercise-thumb";
import { useStartWorkout } from "@/components/workout/use-start-workout";
import { formatPrevious } from "@/components/workout/set-row";
import { db } from "@/lib/db";
import { deleteWorkout, duplicateWorkout, saveWorkout, workoutToRoutine } from "@/lib/repo";
import { useExercises, useWorkouts } from "@/lib/hooks";
import { completedSetCount, estimate1RM, muscleDistribution, PR_LABEL, workoutDurationSec, workoutPRs, workoutVolume } from "@/lib/analytics";
import { formatDuration, formatVolume, formatWeight } from "@/lib/units";
import { SET_TYPE_META } from "@/lib/constants";
import { useSettings } from "@/store/settings";
import { renderWorkoutImage, shareImage } from "@/lib/share-image";
import { fmtDate, fmtTime } from "@/lib/utils";
import type { Routine } from "@/lib/types";

function View() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const done = params.get("done") === "1";
  const router = useRouter();
  const confirm = useConfirm();
  const start = useStartWorkout();
  const w = useLiveQuery(async () => (await db.workouts.get(id)) ?? null, [id]);
  const all = useWorkouts();
  const { map, lookup } = useExercises();
  const { weightUnit: wu, distanceUnit: du, theme } = useSettings();
  const [menu, setMenu] = React.useState(false);
  const healthOn = useSettings((s) => s.healthShortcut);
  const [sentToHealth, setSentToHealth] = React.useState(false);
  React.useEffect(() => setSentToHealth(!!healthSentAt(id)), [id]);
  const { showCalories, calorieEffort } = useSettings();
  const startedAt = w?.startedAt;
  const bodyAt = useLiveQuery(() => getBodyDetails(startedAt ?? Date.now()), [startedAt]);
  const prs = React.useMemo(() => (w && all ? workoutPRs(w, all, lookup) : new Map()), [w, all, lookup]);
  if (w === undefined) return null;
  if (w === null) return <><PageHeader title="Workout" back /><PageBody><p className="pt-10 text-center text-muted">This workout no longer exists.</p></PageBody></>;
  const nth = all ? all.filter((x) => x.startedAt <= w.startedAt).length : 0;
  const muscles = muscleDistribution([w], lookup, false);
  const calories = bodyAt ? estimateCalories(workoutDurationSec(w) / 60, bodyAt, calorieEffort) : null;
  const totalSets = muscles.reduce((a, b) => a + b.sets, 0) || 1;

  const share = async () => {
    const dark = theme !== "light";
    const blob = await renderWorkoutImage(w, map, lookup, wu, prs.size, dark);
    const r = await shareImage(blob, `${w.name.replace(/\W+/g, "-")}.png`, w.name);
    if (r === "downloaded") toast.success("Image saved");
  };
  const repeat = () => {
    const r: Routine = { id: "", name: w.name, order: 0, createdAt: 0, updatedAt: 0, exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ id: s.id, type: s.type, weight: s.weight, reps: s.reps, duration: s.duration, distance: s.distance, floors: s.floors })) })) };
    start({ ...r, id: w.routineId ?? "" });
  };

  const toHealth = async () => {
    if (sentToHealth && !(await confirm({ title: "Send again?", description: "This workout was already sent to Apple Health. Sending it again adds a second copy there.", confirmLabel: "Send again" }))) return;
    setSentToHealth(true);
    sendToHealth(w, calories?.kcal ?? null);
  };

  return (
    <>
      <PageHeader title={done ? "Workout Complete" : "Workout"} back={done ? "/" : true}
        right={<button aria-label="Workout options" onClick={() => setMenu(true)} className="grid h-10 w-10 place-items-center text-accent" data-testid="workout-options"><Ellipsis className="h-6 w-6" /></button>} />
      <PageBody>
        {done && (
          <Card className="mb-3 bg-gradient-to-br from-accent/25 to-transparent p-5 text-center" data-testid="workout-complete">
            <PartyPopper className="mx-auto h-10 w-10 text-accent" />
            <div className="mt-2 text-[22px] font-bold">Great work!</div>
            <div className="text-[14px] text-muted">That was workout #{nth}.{prs.size ? ` You set ${prs.size} new record${prs.size > 1 ? "s" : ""}!` : ""}</div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button variant="soft" onClick={share}><Share2 className="h-4 w-4" /> Share summary</Button>
              {healthOn && <Button variant="soft" onClick={toHealth} data-testid="send-to-health"><HeartPulse className="h-4 w-4" /> {sentToHealth ? "Sent to Health ✓" : "Send to Apple Health"}</Button>}
            </div>
          </Card>
        )}
        <Card className="p-4">
          <h2 className="text-[22px] font-bold" data-testid="view-title">{w.name}</h2>
          <div className="text-[13px] text-muted">{fmtDate(w.startedAt, { weekday: "long", month: "long", day: "numeric", year: "numeric" })} · {fmtTime(w.startedAt)}</div>
          {w.notes && <p className="mt-2 whitespace-pre-wrap text-[15px]">{w.notes}</p>}
          {w.location && <LocationCard location={w.location} />}
          <div className="mt-3 grid grid-cols-4 gap-2">
            <Stat label="Time" value={formatDuration(workoutDurationSec(w))} />
            <Stat label="Volume" value={formatVolume(workoutVolume(w, lookup), wu)} />
            <Stat label="Sets" value={completedSetCount(w)} />
            <Stat label="Records" value={<span className={prs.size ? "text-warning" : ""}>{prs.size}</span>} />
          </div>
          {showCalories && bodyAt && (calories ? (
            <button className="mt-3 flex w-full items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-left" data-testid="est-calories"
              onClick={() => toast(`Estimated from your ${calories.method === "personal" ? "weight, height, age and sex" : "body weight"}, the workout's length and ${calorieEffort} effort. It doesn't know your heart rate, so it can be off by 30% or more. An Apple Watch measures it properly.`, { duration: 9000 })}>
              <Flame className="h-4 w-4 shrink-0 text-warning" />
              <span className="flex-1 text-[14px]"><b className="tabular">≈ {calories.kcal} kcal</b> <span className="text-muted">estimated</span></span>
              <span className="text-[12px] text-muted">How?</span>
            </button>
          ) : (
            <Link href="/profile" className="mt-3 flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-[13px] text-muted" data-testid="calories-need-weight">
              <Flame className="h-4 w-4 shrink-0" /> Add your body weight in Profile to see estimated calories
            </Link>
          ))}
        </Card>

        {muscles.length > 0 && (
          <>
            <SectionTitle>Muscle split</SectionTitle>
            <Card className="space-y-2 p-4">
              {muscles.map((m) => (
                <div key={m.muscle} className="flex items-center gap-3 text-[13px]">
                  <div className="w-24 shrink-0 truncate">{m.muscle}</div>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${(m.sets / totalSets) * 100}%` }} /></div>
                  <div className="w-10 text-right text-muted tabular">{Math.round((m.sets / totalSets) * 100)}%</div>
                </div>
              ))}
            </Card>
          </>
        )}

        <SectionTitle>Exercises</SectionTitle>
        <div className="space-y-3">
          {w.exercises.map((e) => {
            const ex = map.get(e.exerciseId);
            const type = ex?.type ?? "weight_reps";
            let n = 0;
            return (
              <Card key={e.id} className="p-4">
                <Link href={`/exercise?id=${encodeURIComponent(e.exerciseId)}`} className="flex items-center gap-3">
                  <ExerciseThumb ex={ex} size={40} />
                  <div className="min-w-0 flex-1 truncate text-[16px] font-semibold text-accent">{ex?.name ?? "Unknown exercise"}</div>
                </Link>
                {e.notes && <p className="mt-2 text-[14px] text-muted">{e.notes}</p>}
                <div className="mt-3 grid grid-cols-[2.5rem_1fr_auto] gap-y-1.5 text-[14px]">
                  <div className="text-[11px] font-semibold uppercase text-muted">Set</div>
                  <div className="text-[11px] font-semibold uppercase text-muted">Weight & Reps</div>
                  <div className="text-right text-[11px] font-semibold uppercase text-muted">{type === "weight_reps" ? "Est. 1RM" : ""}</div>
                  {e.sets.map((s) => {
                    const label = s.type === "normal" ? String(++n) : SET_TYPE_META[s.type].short;
                    const pr = prs.get(s.id) as (keyof typeof PR_LABEL)[] | undefined;
                    return (
                      <React.Fragment key={s.id}>
                        <div className={`font-bold ${SET_TYPE_META[s.type].className}`}>{label}</div>
                        <div className="tabular">
                          {formatPrevious(s, type, wu, du)}
                          {s.rpe ? <span className="ml-2 text-muted">@{s.rpe}</span> : null}
                          {pr && <span className="ml-2 inline-flex items-center gap-1 text-[12px] font-semibold text-warning"><Trophy className="h-3 w-3" />{pr.map((k) => PR_LABEL[k]).join(", ")}</span>}
                        </div>
                        <div className="text-right text-muted tabular">{type === "weight_reps" && s.weight && s.reps ? formatWeight(estimate1RM(s.weight, s.reps), wu) : ""}</div>
                      </React.Fragment>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => router.push(`/workouts/edit?id=${w.id}`)} data-testid="edit-workout"><Pencil className="h-4 w-4" /> Edit</Button>
          <Button variant="secondary" onClick={share}><Share2 className="h-4 w-4" /> Share</Button>
        </div>
      </PageBody>

      <ActionSheet open={menu} onOpenChange={setMenu} title={w.name} actions={[
        { label: "Edit workout", icon: <Pencil className="h-5 w-5" />, onClick: () => router.push(`/workouts/edit?id=${w.id}`) },
        { label: "Repeat workout", icon: <RotateCcw className="h-5 w-5" />, onClick: repeat },
        { label: "Save as routine", icon: <ClipboardPlus className="h-5 w-5" />, onClick: async () => { await workoutToRoutine(w); toast.success("Saved as a new routine", { action: { label: "View", onClick: () => router.push("/workout") } }); } },
        { label: "Duplicate workout", icon: <Copy className="h-5 w-5" />, onClick: async () => { const d = await duplicateWorkout(w.id); if (d) { toast.success("Workout duplicated (dated now)"); router.push(`/workouts/view?id=${d.id}`); } } },
        { label: "Share image", icon: <Share2 className="h-5 w-5" />, onClick: share },
        ...(healthOn ? [{ label: sentToHealth ? "Send to Apple Health again" : "Send to Apple Health", icon: <HeartPulse className="h-5 w-5" />, onClick: toHealth }] : []),
        {
          label: "Delete workout", icon: <Trash2 className="h-5 w-5" />, destructive: true,
          onClick: async () => {
            if (!(await confirm({ title: "Delete workout?", description: "This removes it from your history and statistics.", confirmLabel: "Delete", destructive: true }))) return;
            const copy = w;
            await deleteWorkout(w.id);
            router.replace("/");
            toast("Workout deleted", { action: { label: "Undo", onClick: () => saveWorkout(copy) }, duration: 6000 });
          },
        },
      ]} />
    </>
  );
}

export default function WorkoutViewPage() {
  return <Suspense><View /></Suspense>;
}
