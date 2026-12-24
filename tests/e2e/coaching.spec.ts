import { test, expect } from "@playwright/test";
import { addExercise, finishWorkout, logSet, startEmpty } from "./helpers";

test("coaching: form cue (hideable), next-set target from last session, progress bar", async ({ page }) => {
  // Last session: 3 × 10 at 80 kg on bench press.
  await startEmpty(page);
  await addExercise(page, "bench press barbell");
  const card = page.getByTestId("exercise-card").first();
  // A brand-new exercise has no history, so no target yet; the cue shows.
  await expect(card.getByTestId("form-cue")).toContainText("Shoulder blades back");
  await expect(card.getByTestId("next-target")).toHaveCount(0);
  await card.getByTestId("add-set").click();
  await card.getByTestId("add-set").click();
  await expect(page.getByTestId("progress-text")).toHaveText("0 of 3 sets");
  for (let i = 0; i < 3; i++) await logSet(page, 0, i, "80", "10");
  await expect(page.getByTestId("progress-text")).toHaveText("All sets done");
  await finishWorkout(page, "Bench day");

  // A routine with a 6-10 range: 10 reps on every set means go up a step.
  const exerciseId = await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((r) => { const q = indexedDB.open("repcraft"); q.onsuccess = () => r(q.result); });
    const ws: { exercises: { exerciseId: string }[] }[] = await new Promise((r) => { const q = db.transaction("workouts").objectStore("workouts").getAll(); q.onsuccess = () => r(q.result); });
    const id = ws[0].exercises[0].exerciseId;
    const now = Date.now();
    const set = (k: number) => ({ id: "rs" + k, type: "normal", weight: null, reps: 6, repsMax: 10 });
    await new Promise((r) => { const tx = db.transaction("routines", "readwrite"); tx.objectStore("routines").put({ id: "r1", name: "Push A", order: 0, folderId: null, createdAt: now, updatedAt: now, exercises: [{ id: "re1", exerciseId: id, sets: [set(1), set(2), set(3)] }] }); tx.oncomplete = r; });
    return id;
  });
  expect(exerciseId).toBeTruthy();
  await page.goto("/workout/");
  await page.getByTestId("start-routine").click();
  const target = page.getByTestId("next-target");
  await expect(target).toHaveAttribute("data-kind", "increase");
  await expect(target).toContainText("82.5 kg × 6");
  await expect(target).toContainText("You hit 10+ reps on every set at 80 kg");
  await target.getByTestId("use-target").click();
  const row = page.getByTestId("set-row").first();
  await expect(row.getByTestId("input-weight")).toHaveValue("82.5");
  await expect(row.getByTestId("input-reps")).toHaveValue("6");
  await expect(page.getByTestId("progress-text")).toHaveText("0 of 3 sets");
  await logSet(page, 0, 0, null, "6");
  await expect(page.getByTestId("progress-text")).toHaveText("1 of 3 sets");
  await expect(page.getByRole("progressbar", { name: "Sets done" })).toHaveAttribute("aria-valuenow", "1");

  // Hide cues from the card, with undo; they stay hidden and the setting reflects it.
  await page.getByTestId("hide-cues").click();
  await expect(page.getByTestId("form-cue")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("form-cue")).toHaveCount(1);
  await page.getByTestId("hide-cues").click();
  await page.goto("/settings/");
  await expect(page.getByTestId("cues-toggle")).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("suggest-toggle").click();
  await expect(page.getByTestId("suggest-toggle")).toHaveAttribute("aria-checked", "false");
  await page.goto("/workout/active/");
  await expect(page.getByTestId("exercise-card")).toHaveCount(1);
  await expect(page.getByTestId("next-target")).toHaveCount(0);
  await expect(page.getByTestId("form-cue")).toHaveCount(0);
});
