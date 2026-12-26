"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Flame, Play, Plus, Dumbbell, SlidersHorizontal, Utensils } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, Empty, SectionTitle } from "@/components/ui/misc";
import { WorkoutCard } from "@/components/workout/workout-card";
import { useStartWorkout } from "@/components/workout/use-start-workout";
import { useIncremental } from "@/components/exercise/exercise-picker";
import { useExercises, useWorkouts } from "@/lib/hooks";
import { useSettings } from "@/store/settings";
import { dayKey, inRange, prCountsByWorkout, startOfWeek, summarize, weekStreak } from "@/lib/analytics";
import { formatDuration, formatVolume } from "@/lib/units";
import { getSchedule } from "@/lib/repo";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { HabitsCard } from "@/components/home/habits-card";
import { CheckInCard } from "@/components/home/checkin-card";
import { LiftCard } from "@/components/home/lift-card";
import { CustomizeHome } from "@/components/home/customize-home";
import { MacroSummary } from "@/components/food/macro-summary";
import { useFoodDay } from "@/components/food/use-food";
import { dayOf } from "@/lib/nutrition";

export default function HomePage() {
  const workouts = useWorkouts();
  const { map, lookup } = useExercises();
  const { weightUnit, weekStartsOn, homeCards } = useSettings();
  const food = useFoodDay(dayOf());
  const [customize, setCustomize] = React.useState(false);
  const start = useStartWorkout();
  const schedule = useLiveQuery(() => getSchedule(), []);
  const routines = useLiveQuery(() => db.routines.toArray(), []);
  const prs = React.useMemo(() => prCountsByWorkout(workouts ?? [], lookup), [workouts, lookup]);
  const { visible, sentinel } = useIncremental(workouts ?? [], 15);

  const now = Date.now();
  const ws = startOfWeek(now, weekStartsOn);
  const week = summarize(inRange(workouts ?? [], ws, ws + 7 * 86_400_000), lookup);
  const streak = weekStreak(workouts ?? [], now, weekStartsOn);
  const days = new Set((workouts ?? []).map((w) => dayKey(w.startedAt)));
  const todayIdx = new Date().getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const todayRoutine = routines?.find((r) => r.id === schedule?.[todayIdx]);

  return (
    <>
      <PageHeader title="Home" large subtitle={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        right={<button aria-label="Customize Home" data-testid="customize-home" className="grid h-10 w-10 place-items-center rounded-full text-muted" onClick={() => setCustomize(true)}><SlidersHorizontal className="h-5 w-5" /></button>} />
      <PageBody>
        <div className="space-y-3">
          {homeCards.map((id) => {
            switch (id) {
              case "week": return <React.Fragment key={id}>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-[15px] font-semibold">This week</div>
            <div className="flex items-center gap-1 text-[13px] font-semibold text-warning" title="Weeks in a row with at least one workout">
              <Flame className="h-4 w-4" /> {streak.current} week streak
            </div>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }, (_, i) => {
              const t = ws + i * 86_400_000 + 3_600_000 * 12;
              const d = new Date(t);
              const done = days.has(dayKey(t));
              const isToday = dayKey(t) === dayKey(now);
              return (
                <div key={i} className="flex flex-col items-center gap-1">
                  <div className="text-[11px] text-muted">{d.toLocaleDateString(undefined, { weekday: "narrow" })}</div>
                  <div className={cn("grid h-8 w-8 place-items-center rounded-full text-[13px] font-semibold", done ? "bg-accent text-white" : "bg-surface-2", isToday && !done && "ring-2 ring-accent")}>
                    {d.getDate()}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div><div className="text-[20px] font-bold tabular" data-testid="week-workouts">{week.workouts}</div><div className="text-[12px] text-muted">Workouts</div></div>
            <div><div className="text-[20px] font-bold tabular">{formatDuration(week.durationSec)}</div><div className="text-[12px] text-muted">Duration</div></div>
            <div><div className="text-[20px] font-bold tabular">{formatVolume(week.volume, weightUnit).split(" ")[0]}</div><div className="text-[12px] text-muted">Volume ({weightUnit})</div></div>
          </div>
        </Card>

              </React.Fragment>;
              case "today": return todayRoutine ? <React.Fragment key={id}>
        
          <Card className="mt-3 flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold uppercase text-accent">Today&apos;s plan</div>
              <div className="truncate text-[16px] font-semibold">{todayRoutine.name}</div>
            </div>
            <Button onClick={() => start(todayRoutine)}><Play className="h-4 w-4 fill-current" /> Start</Button>
          </Card>
              </React.Fragment> : null;
              case "checkin": return <CheckInCard key={id} />;
              case "habits": return <HabitsCard key={id} targets={food.targets} />;
              case "food": return (
                <Link key={id} href="/food" className="block" data-testid="home-food">
                  <Card className="p-4">
                    <div className="mb-3 flex items-center justify-between"><div className="text-[15px] font-semibold">Food today</div><span className="flex items-center gap-1 text-[13px] font-semibold text-accent"><Utensils className="h-4 w-4" /> Log</span></div>
                    <MacroSummary total={food.total} targets={food.targets} compact />
                  </Card>
                </Link>
              );
              case "lift": return <LiftCard key={id} workouts={workouts ?? []} map={map} />;
              case "history": return <div key={id}>
        <SectionTitle action={<Link href="/progress?tab=calendar" className="text-[13px] font-semibold text-accent">Calendar</Link>}>History</SectionTitle>
        {workouts && workouts.length === 0 && (
          <Card>
            <Empty icon={<Dumbbell className="h-6 w-6" />} title="Log your first workout">
              Everything is stored on this device and works offline. No account needed.
              <div className="mt-4 flex justify-center gap-2">
                <Button size="sm" onClick={() => start()} data-testid="home-start"><Plus className="h-4 w-4" /> Start Workout</Button>
                <Button size="sm" variant="soft" asChild><Link href="/programs">Get a Program</Link></Button>
              </div>
            </Empty>
          </Card>
        )}
        <div className="space-y-3">
          {visible.map((w) => <WorkoutCard key={w.id} w={w} lookup={lookup} map={map} unit={weightUnit} prs={prs.get(w.id)} />)}
          {sentinel}
        </div>
              </div>;
              default: return null;
            }
          })}
        </div>
      </PageBody>
      <CustomizeHome open={customize} onOpenChange={setCustomize} />
    </>
  );
}
