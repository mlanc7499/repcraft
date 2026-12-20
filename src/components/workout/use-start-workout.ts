"use client";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/ui/dialog";
import { activeWorkoutStore } from "@/store/workout";
import { useRestTimer } from "@/store/timer";
import { haptic } from "@/lib/haptics";
import type { Routine } from "@/lib/types";

/** Starts a workout (empty or from a routine). Asks before replacing one that's in progress. */
export function useStartWorkout() {
  const router = useRouter();
  const confirm = useConfirm();
  return async (routine?: Routine) => {
    const cur = activeWorkoutStore.getState().draft;
    if (cur) {
      const ok = await confirm({
        title: "Workout in progress",
        description: `“${cur.name}” is still running. Discard it and start a new workout?`,
        confirmLabel: "Discard & Start New",
        cancelLabel: "Resume Current",
        destructive: true,
      });
      if (!ok) { router.push("/workout/active"); return; }
      useRestTimer.getState().skip();
    }
    activeWorkoutStore.getState().start({ routine });
    haptic(15);
    router.push("/workout/active");
  };
}
