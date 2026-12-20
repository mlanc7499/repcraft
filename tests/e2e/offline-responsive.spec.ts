import { expect, test } from "@playwright/test";
import { addExercise, fresh, logSet, startEmpty } from "./helpers";

const PAGES = ["/", "/workout/", "/progress/", "/profile/", "/exercises/", "/programs/", "/settings/", "/social/", "/progress/?tab=body", "/progress/?tab=calendar"];

test("works offline after first load (service worker) and keeps logging", async ({ page, context }) => {
  await fresh(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  // second load so the page is controlled by the SW
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto("/workout/");
  await page.getByTestId("start-empty").click();
  await addExercise(page, "bench press barbell");
  await logSet(page, 0, 0, "70", "8");
  await page.reload();
  await expect(page.getByTestId("set-row").first().getByTestId("input-weight")).toHaveValue("70");
  for (const p of ["/progress/", "/exercises/", "/settings/"]) {
    await page.goto(p);
    await expect(page.getByRole("link", { name: "Home" })).toBeVisible();
  }
  await context.setOffline(false);
});

test("mobile layout: no horizontal overflow, tab bar visible, large touch targets", async ({ page }) => {
  await fresh(page);
  for (const p of PAGES) {
    await page.goto(p);
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `horizontal overflow on ${p}`).toBeLessThanOrEqual(0);
  }
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toBeVisible();
  for (const link of await nav.getByRole("link").all()) {
    const box = (await link.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await startEmpty(page);
  await addExercise(page, "squat barbell");
  const btn = (await page.getByTestId("complete-set").first().boundingBox())!;
  expect(btn.height).toBeGreaterThanOrEqual(36);
  expect(btn.width).toBeGreaterThanOrEqual(36);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
