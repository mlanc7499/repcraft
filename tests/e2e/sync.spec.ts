import { test, expect, type BrowserContext, type Route } from "@playwright/test";
import { SYNC, fakeServer } from "./fake-sync";
import { addExercise, finishWorkout, logSet, startEmpty } from "./helpers";

async function newPhone(browser: import("@playwright/test").Browser, handler: (r: Route) => Promise<void>, onboarded: boolean): Promise<BrowserContext> {
  const ctx = await browser.newContext(onboarded ? { storageState: "tests/e2e/onboarded.json" } : { storageState: { cookies: [], origins: [] } });
  await ctx.route(`${SYNC}/**`, handler);
  return ctx;
}

test("account: sign up on one phone, sign in on another, edits and deletions sync both ways", async ({ browser }) => {
  const server = fakeServer();

  // Phone A: existing user logs a workout, picks a look, then creates an account.
  const a = await (await newPhone(browser, server, true)).newPage();
  await startEmpty(a);
  await addExercise(a, "bench press");
  await logSet(a, 0, 0, "60", "8");
  await finishWorkout(a, "Synced Push Day");
  await a.goto("/settings/appearance/");
  await a.getByTestId("look-baddie").click();
  await a.goto("/settings/");
  await a.getByTestId("create-account").click();
  await a.getByLabel("Username").fill("sam");
  await a.getByLabel("Password", { exact: true }).fill("password123");
  await a.getByLabel("Type it again").fill("password123");
  await a.getByTestId("account-submit").click();
  await expect(a.getByTestId("recovery-code")).toHaveText("ABCD-EFGH-JKLM-NPQR");
  await expect(a.getByTestId("recovery-done")).toBeDisabled();
  await a.getByTestId("recovery-saved").check();
  await a.getByTestId("recovery-done").click();
  // A new account asks for body details; they then sync to the other phone.
  await a.getByLabel("Body weight").fill("80");
  await a.getByTestId("body-save").click();
  await expect(a.getByTestId("account-username")).toHaveText("sam");
  await expect(a.getByTestId("sync-status")).toContainText("Synced", { timeout: 10000 });

  await a.getByTestId("sync-now").click();
  await expect(a.getByTestId("sync-status")).toContainText("Synced");

  // Phone B: brand-new visitor signs in from the welcome screen.
  const b = await (await newPhone(browser, server, false)).newPage();
  await b.goto("/");
  await b.getByTestId("onboarding-sign-in").click();
  await b.getByLabel("Username").fill("sam");
  await b.getByLabel("Password", { exact: true }).fill("wrong-password");
  await b.getByTestId("account-submit").click();
  await expect(b.getByTestId("account-error")).toHaveText("Wrong username or password.");
  await b.getByLabel("Password", { exact: true }).fill("password123");
  await b.getByTestId("account-submit").click();
  await expect(b.getByRole("link", { name: "Workout" })).toBeVisible();
  await expect(b.getByText("Synced Push Day")).toBeVisible();
  // The look came with the account.
  expect(await b.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())).toBe("#ff3fa4");
  // So did the body details entered after sign-up.
  await b.goto("/profile/");
  await expect(b.getByTestId("body-weight")).toHaveText("80 kg");
  await b.goto("/");

  // Delete it on phone B...
  await b.getByText("Synced Push Day").click();
  await b.getByTestId("workout-options").click();
  await b.getByText("Delete workout").click();
  await b.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(b).toHaveURL(/\/$/);
  await b.goto("/settings/");
  await b.getByTestId("sync-now").click();
  await expect(b.getByTestId("sync-status")).toContainText("Synced");

  // ...and it disappears from phone A after a sync.
  await a.getByTestId("sync-now").click();
  await expect(a.getByTestId("sync-status")).toContainText("Synced");
  await a.goto("/");
  await expect(a.getByText("Synced Push Day")).toHaveCount(0);

  // Sign out and erase on phone B: nothing of Sam's is left on it.
  await b.getByTestId("sign-out").click();
  await Promise.all([b.waitForEvent("load"), b.getByTestId("sign-out-erase").click()]); // erasing reloads the app
  await expect(b.getByTestId("onboarding")).toBeVisible();
  const left = await b.evaluate(async () => {
    const req = indexedDB.open("repcraft");
    const d: IDBDatabase = await new Promise((r) => { req.onsuccess = () => r(req.result); });
    const count = (s: string) => new Promise<number>((r) => { const q = d.transaction(s).objectStore(s).count(); q.onsuccess = () => r(q.result); });
    return { workouts: await count("workouts"), account: localStorage.getItem("repcraft-account") };
  });
  expect(left).toEqual({ workouts: 0, account: null });
});

test("account: a Hevy import made while signed in reaches other phones", async ({ browser }) => {
  const server = fakeServer();
  const csv = [
    "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_lbs,reps,distance_miles,duration_seconds,rpe,floors",
    "Imported Pull,2026-12-01T10:00:00+00:00,2026-12-01T11:00:00+00:00,,Lat Pulldown (Cable),,,0,normal,110,10,,,,",
    "Imported Pull,2026-12-01T10:00:00+00:00,2026-12-01T11:00:00+00:00,,Dead Hang,,,0,normal,,,,30,,",
  ].join("\n");
  const a = await (await newPhone(browser, server, true)).newPage();
  await a.goto("/settings/");
  await a.getByTestId("create-account").click();
  await a.getByLabel("Username").fill("pat");
  await a.getByLabel("Password", { exact: true }).fill("password123");
  await a.getByLabel("Type it again").fill("password123");
  await a.getByTestId("account-submit").click();
  await a.getByTestId("recovery-saved").check();
  await a.getByTestId("recovery-done").click();
  await a.getByTestId("body-skip").click(); // body details prompt: not now
  await a.getByTestId("hevy-file").setInputFiles({ name: "workouts.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await a.getByTestId("confirm-import").click();
  await expect(a.getByText(/Imported 1 workout/)).toBeVisible();
  await a.getByTestId("sync-now").click();
  await expect(a.getByTestId("sync-status")).toContainText("Synced");

  const b = await (await newPhone(browser, server, false)).newPage();
  await b.goto("/");
  await b.getByTestId("onboarding-sign-in").click();
  await b.getByLabel("Username").fill("pat");
  await b.getByLabel("Password", { exact: true }).fill("password123");
  await b.getByTestId("account-submit").click();
  await expect(b.getByText("Imported Pull")).toBeVisible();
  await b.getByText("Imported Pull").click();
  await expect(b.getByText("Dead Hang")).toBeVisible(); // the custom exercise came along too
});
