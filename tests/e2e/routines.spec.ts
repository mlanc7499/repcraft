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
  // Folders start closed.
  const folder = page.getByTestId("folder-Push / Pull / Legs");
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("routine-card")).toHaveCount(0);
  await folder.click();
  await expect(page.getByTestId("routine-card")).toHaveCount(3);
  // An opened folder stays open when you come back to the tab...
  await page.goto("/");
  await page.goto("/workout/");
  await expect(page.getByTestId("routine-card")).toHaveCount(3);
  // The program filled in the weekly schedule, which lives on Profile.
  await page.goto("/profile/");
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

test("routine library: covers, add a single routine, then a whole program", async ({ page }) => {
  await page.goto("/workout/");
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page).toHaveURL(/\/programs\/?$/);
  for (const id of ["ppl", "upper-lower", "full-body", "strength-5x5", "bro-split", "glutes-legs", "dumbbell-only", "starter-2day", "eubank-perkfit"])
    await expect(page.getByTestId(`program-${id}`)).toBeVisible();
  const cover = page.getByTestId("program-glutes-legs").locator("img");
  await expect(cover).toHaveAttribute("src", /free-exercise-db\/main\/exercises\/Barbell_Hip_Thrust\/0\.jpg$/);

  await page.getByTestId("program-glutes-legs").click();
  await page.getByTestId("add-routine-0").click();
  await expect(page.getByText("Lower A (Glutes) added to My Routines")).toBeVisible();
  await page.goto("/workout/");
  // Not in a folder, so it's shown without opening anything.
  await expect(page.getByTestId("routine-card")).toHaveCount(1);
  await expect(page.getByTestId("routine-card")).toContainText("Lower A (Glutes)");

  await page.goto("/programs/");
  await page.getByTestId("program-dumbbell-only").click();
  await page.getByTestId("install-program").click();
  await expect(page.getByTestId("folder-Dumbbells Only")).toBeVisible();
  await expect(page.getByTestId("routine-card")).toHaveCount(1);
  await page.getByTestId("folder-Dumbbells Only").click();
  await expect(page.getByTestId("routine-card")).toHaveCount(4);
});

test("credited program: shows who it's based on, links to them, and keeps the superset", async ({ page }) => {
  await page.goto("/programs/");
  await expect(page.getByTestId("program-eubank-perkfit")).toContainText("Based on Alex Eubank & Perkfit");
  await page.getByTestId("program-eubank-perkfit").click();
  const credit = page.getByTestId("program-credit");
  await expect(credit).toContainText("Not affiliated with or endorsed by them.");
  await expect(credit.getByRole("link", { name: "Alex Eubank on Instagram" })).toHaveAttribute("href", "https://www.instagram.com/alex_eubank15/");
  await expect(credit.getByRole("link", { name: "Perkfit on Instagram" })).toHaveAttribute("href", "https://www.instagram.com/perkfitt/");
  await page.getByTestId("add-routine-3").click();
  const supersets = await page.evaluate(async () => {
    const req = indexedDB.open("repcraft");
    const db: IDBDatabase = await new Promise((r) => (req.onsuccess = () => r(req.result)));
    const all: { name: string; exercises: { exerciseId: string; supersetId: string | null }[] }[] = await new Promise((r) => { const q = db.transaction("routines").objectStore("routines").getAll(); q.onsuccess = () => r(q.result); });
    const r = all.find((x) => x.name === "Day 4, Upper")!;
    return r.exercises.filter((e) => e.supersetId).map((e) => e.exerciseId + ":" + (e.supersetId === r.exercises.find((x) => x.supersetId)!.supersetId));
  });
  expect(supersets).toEqual(["Standing_Biceps_Cable_Curl:true", "Triceps_Pushdown:true"]);
});
