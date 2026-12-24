import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { addExercise, fresh, finishWorkout, logSet, startEmpty } from "./helpers";

test.beforeEach(async ({ page }) => fresh(page));

test("exercise library: search, filter, details, custom exercise", async ({ page }) => {
  await page.goto("/exercises/");
  await page.getByLabel("Muscle filter").selectOption("Biceps");
  await page.getByLabel("Equipment filter").selectOption("Dumbbell");
  const rows = page.getByTestId("exercise-row");
  await expect(rows.first()).toContainText("Biceps");
  await page.getByLabel("Search exercises").fill("hammer");
  await expect(rows.first()).toContainText("Hammer");
  await rows.first().click();
  await expect(page.getByTestId("exercise-title")).toContainText("Hammer");
  await page.getByRole("tab", { name: "How to" }).click();
  await expect(page.locator("ol li").first()).toBeVisible();

  await page.goto("/exercises/");
  await page.getByTestId("create-exercise").click();
  await page.getByLabel("Exercise name").fill("Landmine Press");
  await page.getByLabel("Primary muscle group").selectOption("Shoulders");
  await page.getByTestId("save-exercise").click();
  await expect(page.getByTestId("exercise-title")).toHaveText("Landmine Press");
  await page.goto("/exercises/");
  await page.getByRole("tab", { name: "Custom" }).click();
  await expect(page.getByTestId("exercise-row")).toHaveCount(1);
});

test("analytics reflect saved workouts", async ({ page }) => {
  await startEmpty(page);
  await addExercise(page, "squat barbell");
  await logSet(page, 0, 0, "100", "5");
  await finishWorkout(page);
  await page.goto("/progress/");
  await expect(page.getByTestId("tile-workouts")).toContainText("1");
  await expect(page.getByTestId("totals-chart").locator(".recharts-bar-rectangle path")).toHaveCount(1);
  await page.goto("/exercise/?id=Barbell_Squat");
  await expect(page.getByText("Times performed")).toBeVisible();
  await page.getByRole("tab", { name: "Records" }).click();
  await expect(page.getByText("Heaviest Weight")).toBeVisible();
  await page.goto("/progress/?tab=calendar");
  await expect(page.getByTestId("calendar")).toBeVisible();
  await expect(page.getByTestId("workout-card")).toHaveCount(1);
});

test("body measurements are saved and charted", async ({ page }) => {
  await page.goto("/progress/?tab=body");
  await page.getByTestId("add-measurement").click();
  await page.getByLabel(/Value/).fill("82.5");
  await page.getByTestId("save-measurement").click();
  await expect(page.getByTestId("latest-measurement")).toHaveText("82.5 kg");
});

test("progress photos are stored locally", async ({ page }) => {
  await page.goto("/progress/?tab=photos");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.getByTestId("photo-input").setInputFiles({ name: "p.png", mimeType: "image/png", buffer: png });
  await expect(page.getByAltText(/Progress photo/)).toHaveCount(1);
  await page.reload();
  await expect(page.getByAltText(/Progress photo/)).toHaveCount(1);
});

test("import Hevy CSV, then export CSV and JSON", async ({ page }) => {
  const csv = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"
"Push","15 Jan 2024, 18:30","15 Jan 2024, 19:30","","Bench Press (Barbell)",,,0,"normal",185,5,,,
"Push","15 Jan 2024, 18:30","15 Jan 2024, 19:30","","My Odd Machine",,,0,"normal",50,12,,,
"Legs","17 Jan 2024, 07:05","17 Jan 2024, 08:00","","Squat (Barbell)",,,0,"normal",225,5,,,
`;
  await page.goto("/settings/");
  await page.getByTestId("hevy-file").setInputFiles({ name: "workouts.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByTestId("hevy-preview")).toContainText("2 workouts to import");
  await expect(page.getByTestId("hevy-preview")).toContainText("1 new custom exercises");
  await page.getByTestId("confirm-import").click();
  await expect(page.getByText(/Imported 2 workouts/)).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("workout-card")).toHaveCount(2);

  await page.goto("/settings/");
  const [csvDl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-csv").click()]);
  const out = fs.readFileSync(await csvDl.path(), "utf8");
  expect(out.split("\n")[0]).toContain("weight_kg");
  expect(out).toContain("My Odd Machine");
  const [jsonDl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-json").click()]);
  const backup = JSON.parse(fs.readFileSync(await jsonDl.path(), "utf8"));
  expect(backup.app).toBe("repcraft");
  expect(backup.data.workouts).toHaveLength(2);
});

test("floors & time exercise: log floors, see the record", async ({ page }) => {
  await page.goto("/exercises/");
  await page.getByTestId("create-exercise").click();
  await page.getByLabel("Exercise name").fill("Stair Climber");
  await page.getByLabel("Exercise type").selectOption("floors_duration");
  await page.getByLabel("Primary muscle group").selectOption("Quadriceps");
  await page.getByTestId("save-exercise").click();
  await expect(page.getByTestId("exercise-title")).toHaveText("Stair Climber");

  await startEmpty(page);
  await addExercise(page, "stair climber");
  const row = page.getByTestId("set-row").first();
  await expect(page.getByTestId("exercise-card").first()).toContainText("Floors");
  await row.getByTestId("complete-set").click(); // empty: refused
  await expect(row.getByTestId("complete-set")).toHaveAttribute("aria-pressed", "false");
  await row.getByTestId("input-floors").fill("42");
  await row.getByTestId("input-duration").fill("1230");
  await row.getByTestId("complete-set").click();
  await expect(row.getByTestId("input-duration")).toHaveValue("12:30");
  await finishWorkout(page);
  await expect(page.getByText("42 fl 12:30")).toBeVisible();

  await page.goto("/exercises/");
  await page.getByRole("tab", { name: "Custom" }).click();
  await page.getByTestId("exercise-row").first().click();
  await page.getByRole("tab", { name: "Records" }).click();
  await expect(page.getByText("Most Floors")).toBeVisible();
  await expect(page.getByText("42 floors").first()).toBeVisible();
});
