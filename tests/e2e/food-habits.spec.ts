import { test, expect, type Page } from "@playwright/test";
import { SYNC } from "./fake-sync";
import { fresh } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAFElEQVR4nGP8z8DAwMDAxMDAwAAACRoBA7Gr5ccAAAAASUVORK5CYII=", "base64");

async function settings(page: Page, patch: Record<string, unknown>) {
  await page.evaluate((p) => {
    const s = JSON.parse(localStorage.getItem("repcraft-settings") || '{"state":{},"version":1}');
    Object.assign(s.state, p);
    localStorage.setItem("repcraft-settings", JSON.stringify(s));
  }, patch);
}

test("food: AI estimate → edit → log, then follow-up, manual add, edit and recent re-add", async ({ page }) => {
  const asked: { messages: { role: string; content: string }[] }[] = [];
  await page.route(`${SYNC}/v1/ai/meal`, async (route) => {
    const body = JSON.parse(route.request().postData() || "{}");
    asked.push(body);
    if (asked.length === 1) return route.fulfill({ json: { reply: "Was the toast buttered?", items: [
      { name: "Scrambled eggs", portion: "3 large", kcal: 216, protein: 18.9, carbs: 1.2, fat: 15.6 },
      { name: "Sourdough toast", portion: "2 slices", kcal: 230, protein: 7, carbs: 44, fat: 1.5 },
    ] } });
    return route.fulfill({ status: 429, json: { error: "You've used today's 40 AI estimates. You can still add food by hand, and it resets tomorrow." } });
  });
  await fresh(page);
  await settings(page, { kcalTarget: 2000 });
  await page.goto("/food/");
  await expect(page.getByTestId("kcal-left")).toHaveText("2,000");

  await page.getByTestId("ai-input").fill("3 scrambled eggs and 2 slices of sourdough");
  await page.getByTestId("ai-send").click();
  await expect(page.getByTestId("ai-reply")).toContainText("Was the toast buttered?");
  await expect(page.getByTestId("ai-item")).toHaveCount(2);
  // Fix a number, then untick nothing and log both.
  await page.getByTestId("ai-item").nth(1).getByTestId("ai-kcal").fill("250");
  await page.getByLabel("Meal").selectOption("breakfast");
  await page.getByTestId("ai-log").click();
  await expect(page.getByText("Logged 466 kcal to breakfast")).toBeVisible();
  await expect(page.getByTestId("kcal-eaten")).toHaveText("466");
  await expect(page.getByTestId("meal-breakfast").getByTestId("food-entry")).toHaveCount(2);
  expect(asked[0].messages).toEqual([{ role: "user", content: "3 scrambled eggs and 2 slices of sourdough" }]);

  // Server limit: a readable error, the text is kept.
  await page.getByTestId("ai-input").fill("a protein bar");
  await page.getByTestId("ai-send").click();
  await expect(page.getByText("You've used today's 40 AI estimates")).toBeVisible();
  await expect(page.getByTestId("ai-input")).toHaveValue("a protein bar");

  // By hand: calories worked out from macros.
  await page.getByTestId("add-manual").click();
  await page.getByTestId("food-name").fill("Protein shake");
  await page.getByTestId("food-protein").fill("25");
  await page.getByLabel("Carbs g").fill("3");
  await page.getByLabel("Fat g").fill("1");
  await page.getByTestId("food-save").click(); // 25×4 + 3×4 + 1×9 = 121
  await expect(page.getByTestId("kcal-eaten")).toHaveText("587");
  await expect(page.getByTestId("protein-eaten")).toContainText("51");

  // Edit, then delete with undo.
  await page.getByTestId("food-entry").filter({ hasText: "Protein shake" }).click();
  await page.getByTestId("food-kcal").fill("130");
  await page.getByTestId("food-save").click();
  await expect(page.getByTestId("kcal-eaten")).toHaveText("596");
  await page.getByTestId("food-entry").filter({ hasText: "Protein shake" }).click();
  await page.getByTestId("food-delete").click();
  await expect(page.getByTestId("kcal-eaten")).toHaveText("466");
  await page.getByRole("listitem").filter({ hasText: "Deleted Protein shake" }).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("kcal-eaten")).toHaveText("596");

  // Yesterday is empty; recent foods re-add in one tap.
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByTestId("food-day")).toHaveText("Yesterday");
  await expect(page.getByTestId("kcal-eaten")).toHaveText("0");
  await page.getByTestId("recent-food").filter({ hasText: "Scrambled eggs" }).click();
  await expect(page.getByTestId("kcal-eaten")).toHaveText("216");

  // Home's food card shows today.
  await page.goto("/");
  await expect(page.getByTestId("home-food").getByTestId("kcal-eaten")).toHaveText("596");
});

test("targets from body details", async ({ page }) => {
  await fresh(page);
  await page.evaluate(async () => {
    const r = indexedDB.open("repcraft");
    await new Promise((res) => { r.onsuccess = res; });
  });
  await page.goto("/food/");
  await page.getByTestId("open-targets").click();
  await expect(page.getByTestId("targets-preview")).toContainText("Enter a number, or add your body details");
  await page.getByRole("tab", { name: "My own number" }).click();
  await page.getByTestId("kcal-target").fill("2500");
  await expect(page.getByTestId("targets-preview")).toContainText("2,500 kcal");
  await page.getByTestId("targets-save").click();
  await expect(page.getByTestId("kcal-left")).toHaveText("2,500");
});

test("habits: tick, streak, protein ticks itself from the food log; settings switch habits", async ({ page }) => {
  await fresh(page);
  await settings(page, { kcalTarget: 2000, homeCards: ["habits", "week"] });
  await page.waitForFunction(async () => (await indexedDB.databases()).some((d) => d.name === "repcraft" && (d.version ?? 0) > 1));
  // Yesterday all three done.
  await page.evaluate(async () => {
    const d = new Date(Date.now() - 86_400_000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await new Promise<void>((res) => {
      const r = indexedDB.open("repcraft");
      r.onsuccess = () => { const tx = r.result.transaction("habitDays", "readwrite"); tx.objectStore("habitDays").put({ id: key, done: ["protein", "water", "steps"], createdAt: 1, updatedAt: 1 }); tx.oncomplete = () => res(); };
    });
  });
  await page.goto("/");
  await expect(page.getByTestId("habit-streak")).toHaveText("1 day");
  await page.getByTestId("habit-water").click();
  await page.getByTestId("habit-steps").click();
  await expect(page.getByTestId("habit-water")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("habit-steps")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("habit-streak")).toHaveText("1 day");
  // Protein target is 125 g (25% of 2000 kcal without a weight). Log it.
  await page.goto("/food/");
  await page.getByTestId("add-manual").click();
  await page.getByTestId("food-name").fill("Chicken");
  await page.getByTestId("food-protein").fill("130");
  await page.getByTestId("food-save").click();
  await expect(page.getByTestId("protein-eaten")).toContainText("130");
  await page.goto("/");
  await expect(page.getByTestId("habit-protein")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("habit-streak")).toHaveText("2 days");
  // Switch water off in Settings: it leaves the card.
  await page.goto("/settings/");
  await page.getByTestId("habit-toggle-water").click();
  await expect(page.getByTestId("habit-toggle-water")).not.toBeChecked();
  await page.goto("/");
  await expect(page.getByTestId("habit-water")).toHaveCount(0);
});

test("customize Home: hide, show and reorder cards", async ({ page }) => {
  await fresh(page);
  await expect(page.getByTestId("habits-card")).toBeVisible();
  await page.getByTestId("customize-home").click();
  await page.getByTestId("card-toggle-habits").click();
  await page.getByTestId("card-toggle-lift").click();
  await page.getByRole("button", { name: "Move Daily habits up" }).click(); // order changes even while hidden
  await page.getByRole("button", { name: "Move Food today up" }).click();
  await page.getByRole("button", { name: "Move Food today up" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("habits-card")).toHaveCount(0);
  await expect(page.getByTestId("lift-card")).toBeVisible();
  const order = await page.evaluate(() => JSON.parse(localStorage.getItem("repcraft-settings")!).state.homeCards);
  expect(order).toEqual(["week", "today", "food", "checkin", "history", "lift"]);
  // Food card is now right after This week.
  const foodBox = await page.getByTestId("home-food").boundingBox();
  const weekBox = await page.getByTestId("week-workouts").boundingBox();
  expect(foodBox!.y).toBeGreaterThan(weekBox!.y);
});

test("weekly check-in: weight + photos, compare with 4 weeks ago, Home card", async ({ page }) => {
  await fresh(page);
  await page.waitForFunction(async () => (await indexedDB.databases()).some((d) => d.name === "repcraft" && (d.version ?? 0) > 1));
  await expect(page.getByTestId("checkin-card")).toContainText("Time for your weekly check-in");
  // An older check-in, 4 weeks ago, with a photo.
  await page.evaluate(async (b64) => {
    const bin = atob(b64); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: "image/png" });
    const t = Date.now() - 28 * 86_400_000;
    await new Promise<void>((res) => {
      const r = indexedDB.open("repcraft");
      r.onsuccess = () => {
        const tx = r.result.transaction(["photos", "checkins"], "readwrite");
        tx.objectStore("photos").put({ id: "old-p", date: t, blob, createdAt: t, updatedAt: t });
        tx.objectStore("checkins").put({ id: "old-c", date: t, weightKg: 84, photoIds: ["old-p"], createdAt: t, updatedAt: t });
        tx.oncomplete = () => res();
      };
    });
  }, PNG.toString("base64"));
  await page.goto("/checkin/");
  await page.getByTestId("ci-weight").fill("82.5");
  await page.getByTestId("ci-file").setInputFiles({ name: "front.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "Front" })).toBeVisible();
  await page.getByTestId("ci-save").click();
  await expect(page.getByText("Check-in saved")).toBeVisible();
  await expect(page.getByTestId("checkin-row")).toHaveCount(2);
  await expect(page.getByTestId("checkin-compare")).toContainText("4 weeks apart");
  await expect(page.getByTestId("checkin-weight-change")).toHaveText("−1.5 kg");
  const slider = page.getByRole("slider", { name: "Compare photos" });
  await expect(slider).toHaveAttribute("aria-valuenow", "50");
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "55");
  // Body weight entry was added, and Home no longer nags.
  expect(await page.evaluate(async () => new Promise<number>((res) => { const r = indexedDB.open("repcraft"); r.onsuccess = () => { const q = r.result.transaction("measurements").objectStore("measurements").count(); q.onsuccess = () => res(q.result); }; }))).toBe(1);
  await page.goto("/");
  await expect(page.getByTestId("checkin-card-sub")).toContainText("−1.5 kg since");
  await expect(page.getByTestId("checkin-card")).not.toContainText("Time for");
});
