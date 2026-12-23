import { test, expect } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("first visit: welcome, install steps, profile, look; then straight into the app", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("onboarding")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Repcraft" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Repcraft logo" })).toBeVisible();
  await page.getByTestId("onboarding-start").click();

  // iPhone 13 profile = iOS Safari user agent: Share → Add to Home Screen steps.
  await expect(page.getByRole("heading", { name: "Add it to your Home Screen" })).toBeVisible();
  await expect(page.getByText("Add to Home Screen").first()).toBeVisible();
  await page.getByTestId("onboarding-skip-install").click();

  await page.getByLabel("Your name").fill("Sam");
  await page.getByRole("tab", { name: "lbs" }).click();
  await page.getByTestId("onboarding-profile-next").click();

  // About you: lbs was picked above, so weight is in lbs; height in ft/in after switching.
  await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();
  await page.getByLabel("Body weight").fill("176");
  await page.getByRole("tab", { name: "ft" }).click();
  await page.getByLabel("Height, feet").fill("5");
  await page.getByLabel("Height, inches").fill("11");
  await page.getByLabel("Year of birth").fill("1996");
  await page.getByRole("tab", { name: "Male", exact: true }).click();
  await page.getByTestId("body-save").click();

  await page.getByTestId("look-baddie").click();
  await expect(page.getByTestId("look-baddie")).toHaveAttribute("aria-checked", "true");
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  expect(accent).toBe("#ff3fa4");
  await page.getByTestId("onboarding-finish").click();

  await expect(page.getByRole("link", { name: "Workout" })).toBeVisible();
  await page.goto("/profile/");
  await expect(page.getByTestId("profile-name")).toHaveText("Sam");
  await expect(page.getByTestId("body-weight")).toHaveText("176 lbs");
  await expect(page.getByTestId("body-height")).toHaveText("5′11″");
  await expect(page.getByTestId("body-sex")).toHaveText("Male");

  // Look survives a reload and is applied before the app renders.
  await page.reload();
  await expect(page.getByTestId("onboarding")).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())).toBe("#ff3fa4");
});

test("customize: change look, accent, corners; reset to the look's defaults", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("repcraft-settings", JSON.stringify({ state: { onboarded: true }, version: 1 })));
  await page.goto("/settings/");
  await page.getByTestId("customize-app").click();
  await expect(page).toHaveURL(/settings\/appearance/);
  const v = (n: string) => page.evaluate((k) => getComputedStyle(document.documentElement).getPropertyValue(k).trim(), n);

  await page.getByTestId("look-latte").click();
  expect(await v("--background")).toBe("#f4efe9");
  expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(false);

  // Light green is unreadable on Latte's cream cards, so it is disabled there.
  await expect(page.getByTestId("accent-c4f82a")).toBeDisabled();
  await page.getByTestId("accent-7a52b8").click();
  expect(await v("--accent")).toBe("#7a52b8");
  await page.getByTestId("corners-sharp").click();
  expect(await v("--radius-2xl")).toBe("4px");

  await page.getByTestId("reset-tuning").click();
  expect(await v("--accent")).toBe("#7d5d45");
  expect(await v("--radius-2xl")).toBe("18px");
});

test("body details step can be skipped, and rejects nonsense", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("onboarding-start").click();
  await page.getByTestId("onboarding-skip-install").click();
  await page.getByTestId("onboarding-profile-next").click();
  await page.getByLabel("Body weight").fill("3");
  await page.getByTestId("body-save").click();
  await expect(page.getByTestId("body-error")).toHaveText("That weight doesn't look right.");
  await page.getByTestId("body-skip").click();
  await expect(page.getByTestId("onboarding-finish")).toBeVisible();
});
