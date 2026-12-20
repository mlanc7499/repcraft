import { expect, test } from "@playwright/test";

test("desktop layout keeps content centered and readable", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible({ timeout: 15000 });
  const main = (await page.locator("main").first().boundingBox())!;
  expect(main.width).toBeLessThanOrEqual(520);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
