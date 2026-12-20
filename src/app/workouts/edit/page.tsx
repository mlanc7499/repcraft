"use client";
import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "zustand";
import { editWorkoutStore } from "@/store/workout";
import { WorkoutLogger } from "@/components/workout/logger";
import { db } from "@/lib/db";
import { Empty } from "@/components/ui/misc";

function EditInner() {
  const id = useSearchParams().get("id") ?? "";
  const draft = useStore(editWorkoutStore, (s) => s.draft);
  const [missing, setMissing] = React.useState(false);
  React.useEffect(() => {
    // Keep an in-progress edit of the same workout (e.g. after a reload); otherwise load from the database.
    if (editWorkoutStore.getState().draft?.id === id) return;
    db.workouts.get(id).then((w) => (w ? editWorkoutStore.getState().load(w) : setMissing(true)));
  }, [id]);
  if (missing) return <Empty title="Workout not found" />;
  if (!draft || draft.id !== id) return null;
  return <WorkoutLogger store={editWorkoutStore} mode="edit" />;
}

export default function EditWorkoutPage() {
  return <Suspense><EditInner /></Suspense>;
}
