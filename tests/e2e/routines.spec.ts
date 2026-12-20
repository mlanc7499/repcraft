import { expect, test } from "@playwright/test";
import { fresh, finishWorkout } from "./helpers";

test.beforeEach(async ({ page }) => fresh(page));

test("create a routine, start it, and targets appear as placeholders", async ({ page }) => {
  await page.goto("/workout/");
  await page.getByTestId("new-routine").click();
  await page.getByTestId("routine-name").fill("My Push");
  await page.getByTestId("routine-add-exercise").click();
  await page.getByLabel("Search exercise").fill("bench press barbell");
  await page.getByTestId("exercise-row").first().click();
  await page.getByTestId("add-selected").click();
  await expect(page.getByTestId("routine-exercise")).toHaveCount(1);
  await page.getByLabel("reps").first().fill("6-8");
  await page.getByLabel("weight").first().fill("80");
  await page.getByTestId("save-routine").click();
  await expect(page.getByTestId("routine-card")).toContainText("My Push");
  await expect(page.getByTestId("routine-card")).toContainText("Bench Press (Barbell)");

  await page.getByTestId("start-routine").click();
  await expect(page.getByTestId("workout-name")).toHaveValue("My Push");
  await expect(page.getByTestId("set-row")).toHaveCount(3);
  const row = page.getByTestId("set-row").first();
  await expect(row.getByTestId("input-reps")).toHaveAttribute("placeholder", "6-8");
  await expect(row.getByTestId("input-weight")).toHaveAttribute("placeholder", "80");
  await row.getByTestId("complete-set").click();
  await expect(row.getByTestId("input-reps")).toHaveValue("6");
  await finishWorkout(page);
});

test("routine editor survives reload with unsaved changes", async ({ page }) => {
  await page.goto("/workout/");
  await page.getByTestId("new-routine").click();
  await page.getByTestId("routine-name").fill("Unsaved Draft");
  await page.waitForTimeout(200);
  await page.reload();
  await expect(page.getByTestId("routine-name")).toHaveValue("Unsaved Draft");
});

test("install a program template with weekly schedule", async ({ page }) => {
  await page.goto("/programs/");
  await page.getByTestId("program-ppl").click();
  await page.getByTestId("install-program").click();
  await expect(page).toHaveURL(/\/workout\/?$/);
  await expect(page.getByTestId("routine-card")).toHaveCount(3);
  await expect(page.getByText("Push / Pull / Legs").first()).toBeVisible();
  await page.goto("/programs/");
  await expect(page.getByLabel("Monday routine")).toHaveValue(/r_/);
  await expect(page.getByLabel("Sunday routine")).toHaveValue("");
});

test("save a finished workout as a routine", async ({ page }) => {
  await page.goto("/workout/");
  await page.getByTestId("start-empty").click();
  await page.getByTestId("add-exercise").click();
  await page.getByLabel("Search exercise").fill("plank");
  await page.getByTestId("exercise-row").first().click();
  await page.getByTestId("add-selected").click();
  const row = page.getByTestId("set-row").first();
  await row.getByTestId("input-duration").fill("130");
  await row.getByTestId("complete-set").click();
  await expect(row.getByTestId("input-duration")).toHaveValue("1:30");
  await finishWorkout(page, "Core");
  await page.getByTestId("workout-options").click();
  await page.getByRole("button", { name: "Save as routine" }).click();
  await expect(page.getByText("Saved as a new routine")).toBeVisible();
  await page.goto("/workout/");
  await expect(page.getByTestId("routine-card")).toContainText("Core");
});
