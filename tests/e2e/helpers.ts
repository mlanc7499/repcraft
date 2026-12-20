import { expect, type Page } from "@playwright/test";

export async function fresh(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Workout" })).toBeVisible({ timeout: 15000 });
}

export async function addExercise(page: Page, query: string) {
  await page.getByTestId("add-exercise").click();
  await page.getByLabel("Search exercise").fill(query);
  await page.getByTestId("exercise-row").first().click();
  await page.getByTestId("add-selected").click();
}

export async function startEmpty(page: Page) {
  await page.goto("/workout/");
  await page.getByTestId("start-empty").click();
  await expect(page).toHaveURL(/workout\/active/);
}

/** Logs one completed set on the card at `card` index, set index `i`. */
export async function logSet(page: Page, card: number, i: number, weight: string | null, reps: string) {
  const c = page.getByTestId("exercise-card").nth(card);
  const row = c.getByTestId("set-row").nth(i);
  if (weight !== null) await row.getByTestId("input-weight").fill(weight);
  await row.getByTestId("input-reps").fill(reps);
  await row.getByTestId("complete-set").click();
}

export async function finishWorkout(page: Page, name?: string) {
  await page.getByTestId("finish-workout").click();
  if (name) await page.getByTestId("finish-name").fill(name);
  await page.getByTestId("save-workout").click();
  await expect(page.getByTestId("workout-complete")).toBeVisible();
}
