import { test, expect } from "@playwright/test";
import { addExercise, finishWorkout, logSet, startEmpty } from "./helpers";

test("calorie estimate: asks for weight, then shows an estimate; body details are editable in Profile", async ({ page }) => {
  await startEmpty(page);
  await addExercise(page, "bench press");
  await logSet(page, 0, 0, "60", "8");
  await finishWorkout(page, "Calories Test");
  await expect(page.getByTestId("calories-need-weight")).toBeVisible();

  await page.goto("/profile/");
  await expect(page.getByTestId("body-weight")).toHaveText("–");
  await page.getByTestId("edit-body").click();
  await page.getByLabel("Body weight").fill("80");
  await page.getByTestId("body-save").click();
  await expect(page.getByTestId("body-weight")).toHaveText("80 kg");

  // Change it later: the new weight replaces the shown one and goes into the weight history.
  await page.getByTestId("edit-body").click();
  await expect(page.getByLabel("Body weight")).toHaveValue("80");
  await page.getByLabel("Body weight").fill("82.5");
  await page.getByLabel("Height").fill("180");
  await page.getByTestId("body-save").click();
  await expect(page.getByTestId("body-weight")).toHaveText("82.5 kg");
  await expect(page.getByTestId("body-height")).toHaveText("180 cm");
  expect(await page.evaluate(async () => {
    const req = indexedDB.open("repcraft");
    const db: IDBDatabase = await new Promise((r) => (req.onsuccess = () => r(req.result)));
    const all: { type: string; value: number }[] = await new Promise((r) => { const q = db.transaction("measurements").objectStore("measurements").getAll(); q.onsuccess = () => r(q.result); });
    return all.filter((m) => m.type === "bodyweight").map((m) => m.value).sort((a, b) => a - b);
  })).toEqual([80, 82.5]);

  await page.goBack(); await page.goBack();
  await page.goto("/");
  await page.getByText("Calories Test").first().click();
  await expect(page.getByTestId("est-calories")).toContainText(/≈ \d+ kcal/);
  await expect(page.getByTestId("est-calories")).toContainText("estimated");

  // Off in Settings: gone.
  await page.goto("/settings/");
  await page.getByTestId("calories-toggle").click();
  await page.goto("/");
  await page.getByText("Calories Test").first().click();
  await expect(page.getByTestId("view-title")).toBeVisible();
  await expect(page.getByTestId("est-calories")).toHaveCount(0);
});
