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
  // No body weight yet, so calories are left out; failures come back to the Health page.
  const sent = await opened();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("shortcuts://x-callback-url/run-shortcut?name=Repcraft%20to%20Health&input=text&text=" + encodeURIComponent('{"minutes":1}'));
  expect(decodeURIComponent(sent[0].split("&x-error=")[1])).toMatch(/\/settings\/health\/\?shortcut=error$/);
  await expect(page.getByTestId("send-to-health")).toHaveText(/Sent to Health/);

  // Sending again asks first, so Health doesn't get duplicates by accident.
  await page.getByTestId("send-to-health").click();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(await opened()).toHaveLength(1);
});

test("Health page: test button, and a readable fix when Shortcuts reports an error", async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __opened: string[] }).__opened = []; (window as unknown as { __repcraftOpenUrl: (u: string) => void }).__repcraftOpenUrl = (u) => (window as unknown as { __opened: string[] }).__opened.push(u); });
  await page.goto("/settings/health/");
  await expect(page.getByTestId("health-error")).toHaveCount(0);
  await page.getByTestId("health-test").click();
  const opened = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
  expect(opened[0]).toContain(encodeURIComponent('{"minutes":1}'));
  await page.goto("/settings/health/?shortcut=error&errorMessage=" + encodeURIComponent("Shortcuts is not allowed to access Health"));
  await expect(page.getByTestId("health-error-title")).toHaveText("Shortcuts isn't allowed to write to Health");
  await expect(page.getByTestId("health-error")).toContainText("Data Access & Devices");
  await expect(page.getByTestId("health-error")).toContainText("Shortcuts is not allowed to access Health");
});
