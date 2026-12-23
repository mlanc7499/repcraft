import { test, expect } from "@playwright/test";
import { addExercise, finishWorkout, logSet, startEmpty } from "./helpers";

test("Apple Health: setup page, then Send to Apple Health runs the shortcut once per workout", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __opened: string[] }).__opened = [];
    (window as unknown as { __repcraftOpenUrl: (u: string) => void }).__repcraftOpenUrl = (u) => (window as unknown as { __opened: string[] }).__opened.push(u);
  });
  // Off by default: no button.
  await startEmpty(page);
  await addExercise(page, "bench press");
  await logSet(page, 0, 0, "60", "8");
  await finishWorkout(page, "Health Test");
  await expect(page.getByTestId("send-to-health")).toHaveCount(0);

  await page.goto("/settings/");
  await page.getByTestId("apple-health").click();
  await expect(page.getByText("Repcraft to Health").first()).toBeVisible();
  await page.getByTestId("health-toggle").click();
  await expect(page.getByTestId("health-toggle")).toBeChecked();

  await startEmpty(page);
  await addExercise(page, "bench press");
  await logSet(page, 0, 0, "60", "8");
  await finishWorkout(page, "Health Test 2");
  await page.getByTestId("send-to-health").click();
  const opened = () => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
  // No body weight yet, so calories are sent as 0.
  expect(await opened()).toEqual(["shortcuts://run-shortcut?name=Repcraft%20to%20Health&input=text&text=" + encodeURIComponent('{"minutes":1,"calories":0}')]);
  await expect(page.getByTestId("send-to-health")).toHaveText(/Sent to Health/);

  // Sending again asks first, so Health doesn't get duplicates by accident.
  await page.getByTestId("send-to-health").click();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(await opened()).toHaveLength(1);
});
