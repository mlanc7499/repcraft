import { expect, test } from "@playwright/test";
import { addExercise, finishWorkout, fresh, logSet, startEmpty } from "./helpers";

test.beforeEach(async ({ page }) => fresh(page));

test("log a full workout: add exercises, sets, set types, complete, finish, view history", async ({ page }) => {
  await startEmpty(page);
  await addExercise(page, "bench press barbell");
  await expect(page.getByTestId("exercise-name").first()).toHaveText("Bench Press (Barbell)");
  await logSet(page, 0, 0, "60", "10");
  await page.getByTestId("rest-timer").getByRole("button", { name: "Skip" }).click();
  await page.getByTestId("add-set").click();
  await logSet(page, 0, 1, "100", "5");
  await page.getByTestId("add-set").click();
  // Change set 3 to a drop set via the set-number menu
  await page.getByTestId("set-row").nth(2).getByTestId("set-type").click();
  await page.getByRole("button", { name: "Drop Set" }).click();
  await expect(page.getByTestId("set-row").nth(2).getByTestId("set-type")).toHaveText("D");
  await logSet(page, 0, 2, "80", "8");
  await expect(page.getByTestId("workout-sets")).toHaveText("3");
  await expect(page.getByTestId("workout-volume")).toHaveText("1,740 kg");

  // Second exercise, then delete its empty set via the menu and remove it
  await addExercise(page, "squat barbell");
  await expect(page.getByTestId("exercise-card")).toHaveCount(2);
  await page.getByTestId("exercise-menu").nth(1).click();
  await page.getByRole("button", { name: "Remove exercise" }).click();
  await expect(page.getByTestId("exercise-card")).toHaveCount(1);

  await finishWorkout(page, "Chest Day");
  await expect(page.getByTestId("view-title")).toHaveText("Chest Day");
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByTestId("workout-card")).toHaveCount(1);
  await expect(page.getByTestId("workout-card")).toContainText("3 × Bench Press (Barbell)");
  await expect(page.getByTestId("week-workouts")).toHaveText("1");
});

test("cannot complete a set without reps; previous values auto-fill next time; PR is detected", async ({ page }) => {
  await startEmpty(page);
  await addExercise(page, "bench press barbell");
  await page.getByTestId("complete-set").first().click();
  await expect(page.getByText("Enter reps to complete this set")).toBeVisible();
  await expect(page.getByTestId("complete-set").first()).toHaveAttribute("aria-pressed", "false");
  await logSet(page, 0, 0, "100", "5");
  await finishWorkout(page);

  await startEmpty(page);
  await addExercise(page, "bench press barbell");
  const row = page.getByTestId("set-row").first();
  await expect(row).toContainText("100kg × 5");
  await expect(row.getByTestId("input-weight")).toHaveAttribute("placeholder", "100");
  // Tick with empty inputs -> uses previous values
  await row.getByTestId("complete-set").click();
  await expect(row.getByTestId("input-weight")).toHaveValue("100");
  await expect(row.getByTestId("input-reps")).toHaveValue("5");
  // Heavier set -> PR toast + badge
  await page.getByTestId("rest-timer").getByRole("button", { name: "Skip" }).click();
  await page.getByTestId("add-set").click();
  await logSet(page, 0, 1, "105", "5");
  await expect(page.getByText(/New PR/)).toBeVisible();
  await expect(page.getByTestId("set-row").nth(1)).toContainText("PR");
});

test("active workout survives a full page reload, including the rest timer", async ({ page }) => {
  await startEmpty(page);
  await addExercise(page, "deadlift barbell");
  await logSet(page, 0, 0, "140", "3");
  await expect(page.getByTestId("rest-timer")).toBeVisible();
  await page.getByTestId("workout-name").fill("Reload test");
  await page.reload();
  await expect(page.getByTestId("workout-name")).toHaveValue("Reload test");
  await expect(page.getByTestId("set-row").first().getByTestId("input-weight")).toHaveValue("140");
  await expect(page.getByTestId("complete-set").first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("rest-timer")).toBeVisible();
  // minimize -> resume bar on other tabs
  await page.getByTestId("minimize-workout").click();
  await expect(page.getByTestId("active-workout-bar")).toBeVisible();
  await page.goto("/progress/");
  await page.getByTestId("active-workout-bar").click();
  await expect(page).toHaveURL(/workout\/active/);
});

test("rest timer counts down, adjusts with +15/-15 and can be skipped", async ({ page }) => {
  await startEmpty(page);
  await addExercise(page, "bench press barbell");
  await logSet(page, 0, 0, "50", "10");
  const timer = page.getByTestId("rest-remaining");
  await expect(timer).toHaveText(/1:(30|29|28)/);
  await page.getByRole("button", { name: "+15" }).click();
  await expect(timer).toHaveText(/1:4[3-5]/);
  await page.getByRole("button", { name: "-15" }).click();
  await page.getByRole("button", { name: "-15" }).click();
  await expect(timer).toHaveText(/1:1[3-5]/);
  const t1 = await timer.textContent();
  await page.waitForTimeout(2200);
  expect(await timer.textContent()).not.toBe(t1);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByTestId("rest-timer")).toBeHidden();
  // Per-exercise rest setting: turn off
  await page.getByTestId("rest-setting").click();
  await page.getByRole("button", { name: "Off", exact: true }).click();
  await page.getByTestId("add-set").click();
  await logSet(page, 0, 1, "50", "10");
  await expect(page.getByTestId("rest-timer")).toBeHidden();
});

test("supersets: grouping and rest only after the last exercise", async ({ page }) => {
  await startEmpty(page);
  await page.getByTestId("add-exercise").click();
  await page.getByLabel("Search exercise").fill("bicep curl barbell");
  await page.getByTestId("exercise-row").first().click();
  await page.getByLabel("Search exercise").fill("triceps pushdown");
  await page.getByTestId("exercise-row").first().click();
  await page.getByRole("button", { name: "Superset" }).click();
  await expect(page.getByTestId("exercise-card").first()).toContainText("Superset");
  await expect(page.getByTestId("exercise-card").nth(1)).toContainText("Superset");
  await logSet(page, 0, 0, "30", "10");
  await expect(page.getByTestId("rest-timer")).toBeHidden();
  await logSet(page, 1, 0, "25", "12");
  await expect(page.getByTestId("rest-timer")).toBeVisible();
});

test("discard workout asks for confirmation", async ({ page }) => {
  await startEmpty(page);
  await addExercise(page, "squat barbell");
  await page.getByTestId("discard-workout").click();
  await page.getByTestId("confirm-ok").click();
  await expect(page).toHaveURL(/\/workout\/?$/);
  await expect(page.getByTestId("active-workout-bar")).toHaveCount(0);
});

test("edit a completed workout and duplicate it", async ({ page }) => {
  await startEmpty(page);
  await addExercise(page, "squat barbell");
  await logSet(page, 0, 0, "100", "5");
  await finishWorkout(page, "Leg Day");
  await page.getByTestId("edit-workout").click();
  await expect(page.getByText("Edit Workout")).toBeVisible();
  await page.getByTestId("set-row").first().getByTestId("input-weight").fill("110");
  await page.getByTestId("workout-name").fill("Leg Day (edited)");
  await page.getByTestId("finish-workout").click();
  await expect(page.getByTestId("view-title")).toHaveText("Leg Day (edited)");
  await expect(page.getByText("110kg × 5")).toBeVisible();
  await page.getByTestId("workout-options").click();
  await page.getByRole("button", { name: "Duplicate workout" }).click();
  await expect(page.getByTestId("view-title")).toHaveText("Leg Day (edited) (copy)");
});

test("pounds: entered values display and store correctly", async ({ page }) => {
  await page.goto("/settings/");
  await page.getByRole("tab", { name: "lbs" }).click();
  await startEmpty(page);
  await addExercise(page, "bench press barbell");
  await expect(page.getByTestId("exercise-card")).toContainText("lbs");
  await logSet(page, 0, 0, "225", "5");
  await expect(page.getByTestId("workout-volume")).toHaveText("1,125 lbs");
  await finishWorkout(page);
  await expect(page.getByText("225lbs × 5")).toBeVisible();
  await page.goto("/settings/");
  await page.getByRole("tab", { name: "kg" }).click();
  await page.goto("/");
  await expect(page.getByTestId("workout-card")).toContainText("510 kg");
});
