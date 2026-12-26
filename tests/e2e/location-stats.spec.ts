import { test, expect, type Page } from "@playwright/test";
import { addExercise, logSet, startEmpty } from "./helpers";

async function mockPlaces(page: Page) {
  const calls: string[] = [];
  await page.route("https://nominatim.openstreetmap.org/**", async (route) => {
    const url = route.request().url();
    calls.push(url);
    const body = url.includes("/reverse")
      ? { name: "Home Gym", display_name: "Home Gym, 1 Main St, Waco, Texas, USA", lat: "31.55", lon: "-97.15" }
      : [{ name: "Train Waco", display_name: "Train Waco, 500 Austin Ave, Waco, Texas, 76701, USA", lat: "31.5547", lon: "-97.1347" }];
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  // The map tiles come from openstreetmap.org; keep the test offline.
  await page.route("https://www.openstreetmap.org/**", (r) => r.fulfill({ contentType: "text/html", body: "<html><body>map</body></html>" }));
  return calls;
}

test("workout location: search, save, map + Google Maps link; recent places; type-in without a map", async ({ page }) => {
  const calls = await mockPlaces(page);
  await startEmpty(page);
  await addExercise(page, "bench press");
  await logSet(page, 0, 0, "60", "8");
  await page.getByTestId("finish-workout").click();
  await page.getByTestId("finish-name").fill("Located");
  await page.getByTestId("location-field").click();
  await page.getByLabel("Search for a place").fill("train waco");
  expect(calls).toHaveLength(0); // no search-as-you-type
  await page.getByTestId("place-search").click();
  await page.getByTestId("place-results").getByText("Train Waco").click();
  await expect(page.getByTestId("location-field")).toContainText("Train Waco");
  await expect(page.getByTestId("location-field")).toContainText("500 Austin Ave");
  await page.getByTestId("save-workout").click();

  const card = page.getByTestId("workout-location");
  await expect(card.getByTestId("location-name")).toHaveText("Train Waco");
  await expect(card.getByTestId("location-map")).toHaveAttribute("src", /openstreetmap\.org\/export\/embed\.html\?bbox=.*marker=31\.5547%2C-97\.1347/);
  await expect(card.getByTestId("open-google-maps")).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=31.5547%2C-97.1347");

  // It shows in the history on Home, and is offered as a recent place next time.
  await page.goto("/");
  await expect(page.getByTestId("card-location").first()).toHaveText("Train Waco");

  await startEmpty(page);
  await addExercise(page, "bench press");
  await logSet(page, 0, 0, "60", "8");
  await page.getByTestId("finish-workout").click();
  await page.getByTestId("location-field").click();
  await expect(page.getByTestId("place-recent")).toContainText("Train Waco");
  // A place typed in by hand, with no coordinates: saved by name, no map, Google Maps searches the name.
  await page.getByLabel("Search for a place").fill("Garage");
  await page.getByTestId("place-search").click();
  await page.getByTestId("place-as-typed").click();
  await page.getByTestId("save-workout").click();
  await expect(page.getByTestId("location-name")).toHaveText("Garage");
  await expect(page.getByTestId("location-map")).toHaveCount(0);
  await expect(page.getByTestId("open-google-maps")).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=Garage");
});

test("current location uses the browser's position and names the place", async ({ page, context }) => {
  await mockPlaces(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 31.55, longitude: -97.15 });
  await startEmpty(page);
  await addExercise(page, "bench press");
  await logSet(page, 0, 0, "60", "8");
  await page.getByTestId("finish-workout").click();
  await page.getByTestId("location-field").click();
  await page.getByTestId("place-here").click();
  await expect(page.getByTestId("location-field")).toContainText("Home Gym");
});

async function seed(page: Page) {
  // Workouts made through the app's own database: today, 3 days ago, and 40 days ago (the period before).
  await page.goto("/");
  await page.waitForFunction(async () => (await indexedDB.databases()).some((d) => d.name === "repcraft" && (d.version ?? 0) > 1));
  await page.evaluate(async () => {
    const req = indexedDB.open("repcraft");
    const db: IDBDatabase = await new Promise((r) => (req.onsuccess = () => r(req.result)));
    const day = 86_400_000;
    const mk = (id: string, daysAgo: number, exerciseId: string, sets: number) => {
      const start = Date.now() - daysAgo * day - 3_600_000;
      return {
        id, name: id, startedAt: start, endedAt: start + 3_000_000, createdAt: start, updatedAt: start, exerciseIds: [exerciseId], source: "app",
        exercises: [{ id: id + "e", exerciseId, supersetId: null, restSeconds: null, sets: Array.from({ length: sets }, (_, i) => ({ id: id + i, type: "normal", weight: 100, reps: 5, completed: true })) }],
      };
    };
    const tx = db.transaction("workouts", "readwrite");
    for (const w of [mk("Chest Day", 0, "Barbell_Bench_Press_-_Medium_Grip", 4), mk("Leg Day", 3, "Barbell_Squat", 3), mk("Old Back", 40, "Wide-Grip_Lat_Pulldown", 2)]) tx.objectStore("workouts").put(w);
    await new Promise((r) => (tx.oncomplete = r));
  });
}

test("stats: one range drives totals, body map, radar and muscle list; old Statistics link redirects", async ({ page }) => {
  await seed(page);
  await page.goto("/statistics/");
  await expect(page).toHaveURL(/\/progress\/?$/);
  await expect(page.getByRole("heading", { name: "Stats" })).toBeVisible();

  // 30 days: 2 workouts now vs 1 before; 7 sets vs 2.
  await expect(page.getByTestId("tile-workouts")).toContainText("2");
  await expect(page.getByTestId("tile-workouts")).toContainText("1 more");
  await expect(page.getByTestId("tile-sets")).toContainText("7");
  await expect(page.getByTestId("tile-sets")).toContainText("5 more");
  await expect(page.getByTestId("body-front").locator('[data-muscle="Chest"]').first()).toHaveAttribute("data-sets", "4");
  await expect(page.getByTestId("body-front").locator('[data-muscle="Quadriceps"]').first()).toHaveAttribute("data-sets", "3");
  await expect(page.locator("[data-figure]")).toHaveAttribute("data-figure", "male");
  await expect(page.getByTestId("radar")).toBeVisible();
  await expect(page.getByTestId("muscle-list")).toContainText("Chest");
  await expect(page.getByTestId("totals-chart")).toBeVisible();
  // 7 days: the 40-day-old workout is not "the period before" any more.
  await page.getByRole("tab", { name: "7 days" }).click();
  await expect(page.getByTestId("tile-workouts")).toContainText("2 more");
  // Four sections; photos live under Body.
  for (const name of ["Overview", "Exercises", "Body", "Calendar"]) await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await page.goto("/progress/?tab=photos");
  await expect(page.getByTestId("add-photo")).toBeVisible();
  await expect(page.getByTestId("add-measurement")).toBeVisible();
});

test("profile: you, your schedule, your body; no duplicate charts or history", async ({ page }) => {
  await seed(page);
  await page.goto("/profile/");
  await expect(page.getByTestId("profile-workouts")).toHaveText("3");
  await expect(page.getByTestId("weekly-schedule")).toBeVisible();
  await expect(page.getByLabel("Monday routine")).toHaveValue("");
  await expect(page.getByTestId("body-card")).toBeVisible();
  await expect(page.getByTestId("workout-card")).toHaveCount(0);
  await page.getByText("Stats & records").click();
  await expect(page).toHaveURL(/progress/);
});

test("exercises saved as Other get their muscles filled in; unknown ones show as Not set with a link", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(async () => (await indexedDB.databases()).some((d) => d.name === "repcraft" && (d.version ?? 0) > 1));
  await page.evaluate(async () => {
    const req = indexedDB.open("repcraft");
    const db: IDBDatabase = await new Promise((r) => (req.onsuccess = () => r(req.result)));
    const now = Date.now();
    const cx = (id: string, name: string) => ({ id, name, primaryMuscle: "Other", secondaryMuscles: [], equipment: "Other", type: "weight_reps", instructions: [], images: [], custom: true, createdAt: now, updatedAt: now });
    const tx = db.transaction(["exercises", "workouts"], "readwrite");
    tx.objectStore("exercises").put(cx("cx_a", "Forearm Twists"));
    tx.objectStore("exercises").put(cx("cx_b", "Coach's Special"));
    const start = now - 3_600_000;
    tx.objectStore("workouts").put({ id: "w1", name: "Mixed", startedAt: start, endedAt: start + 1_800_000, createdAt: start, updatedAt: start, source: "app", exerciseIds: ["cx_a", "cx_b"],
      exercises: ["cx_a", "cx_b"].map((id) => ({ id: id + "e", exerciseId: id, supersetId: null, restSeconds: null, sets: [0, 1, 2].map((i) => ({ id: id + i, type: "normal", weight: 10, reps: 10, completed: true })) })) });
    await new Promise((r) => (tx.oncomplete = r));
  });
  await page.goto("/progress/");
  const list = page.getByTestId("muscle-list");
  await expect(list).toContainText("Forearms");
  await expect(list).toContainText("Not set");
  await expect(list).not.toContainText("Other");
  await page.getByTestId("untagged").getByText("Coach's Special").click();
  await expect(page).toHaveURL(/exercise\/?\?id=cx_b/);
});

test("body map figure follows Settings", async ({ page }) => {
  await seed(page);
  await page.goto("/settings/");
  await page.getByRole("tab", { name: "Female" }).click();
  await page.goto("/progress/");
  await expect(page.locator("[data-figure]")).toHaveAttribute("data-figure", "female");
  await expect(page.getByTestId("body-front").locator('[data-muscle="Chest"]').first()).toHaveAttribute("data-sets", "4");
});
