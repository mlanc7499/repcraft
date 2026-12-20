"use client";
import Link from "next/link";
import { useStore } from "zustand";
import { activeWorkoutStore } from "@/store/workout";
import { WorkoutLogger } from "@/components/workout/logger";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/misc";
import { Dumbbell } from "lucide-react";

export default function ActiveWorkoutPage() {
  const draft = useStore(activeWorkoutStore, (s) => s.draft);
  if (!draft)
    return (
      <div className="mx-auto max-w-lg px-4 pt-24">
        <Empty icon={<Dumbbell className="h-6 w-6" />} title="No workout in progress">Start an empty workout or pick a routine.</Empty>
        <Button asChild className="w-full"><Link href="/workout">Go to Workout</Link></Button>
      </div>
    );
  return <WorkoutLogger store={activeWorkoutStore} mode="active" />;
}
