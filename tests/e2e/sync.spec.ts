import { test, expect, type BrowserContext, type Route } from "@playwright/test";
import { addExercise, finishWorkout, logSet, startEmpty } from "./helpers";

// A stand-in for the sync server (worker/) so these tests never touch the live one.
// worker/test/api.test.mjs tests the real server.
const SYNC = "https://repcraft-sync.repcraft-sync.workers.dev";
type Rec = { kind: string; id: string; data: unknown; deleted: boolean; rev: number; updatedAt: number };
function fakeServer() {
  const users = new Map<string, { password: string; rev: number; records: Map<string, Rec> }>();
  const tokens = new Map<string, string>();
  let n = 0;
  return async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    if (req.method() === "OPTIONS") return json(204, {});
    const body = req.postData() ? JSON.parse(req.postData()!) : {};
    const p = url.pathname;
    if (p === "/v1/signup") {
      if (users.has(body.username)) return json(409, { error: "That username is taken." });
      users.set(body.username, { password: body.password, rev: 0, records: new Map() });
      const t = `tok${++n}`.padEnd(64, "0"); tokens.set(t, body.username);
      return json(200, { token: t, username: body.username, recoveryCode: "ABCD-EFGH-JKLM-NPQR" });
    }
    if (p === "/v1/login") {
      const u = users.get(body.username);
      if (!u || u.password !== body.password) return json(401, { error: "Wrong username or password." });
      const t = `tok${++n}`.padEnd(64, "0"); tokens.set(t, body.username);
      return json(200, { token: t, username: body.username });
    }
    const who = tokens.get((req.headers()["authorization"] || "").replace("Bearer ", ""));
    if (!who) return json(401, { error: "Please sign in." });
    const u = users.get(who)!;
    if (p === "/v1/logout") { tokens.delete((req.headers()["authorization"] || "").replace("Bearer ", "")); return json(200, { ok: true }); }
    if (p === "/v1/sync" && req.method() === "POST") {
      for (const c of body.changes) u.records.set(`${c.kind}/${c.id}`, { kind: c.kind, id: c.id, data: c.deleted ? null : c.data, deleted: !!c.deleted, rev: ++u.rev, updatedAt: c.updatedAt });
      return json(200, { rev: u.rev, applied: body.changes.length });
    }
    if (p === "/v1/sync") {
      const since = Number(url.searchParams.get("since"));
      const records = [...u.records.values()].filter((r) => r.rev > since).sort((a, b) => a.rev - b.rev);
      return json(200, { records, rev: records.length ? records[records.length - 1].rev : since, more: false });
    }
    return json(404, { error: "Not found." });
  };
}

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
  await expect(a.getByTestId("account-username")).toHaveText("sam");
  await expect(a.getByTestId("sync-status")).toContainText("Synced", { timeout: 10000 });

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
  await b.getByTestId("sign-out-erase").click();
  await expect(b.getByTestId("onboarding")).toBeVisible();
  const left = await b.evaluate(async () => {
    const req = indexedDB.open("repcraft");
    const d: IDBDatabase = await new Promise((r) => { req.onsuccess = () => r(req.result); });
    const count = (s: string) => new Promise<number>((r) => { const q = d.transaction(s).objectStore(s).count(); q.onsuccess = () => r(q.result); });
    return { workouts: await count("workouts"), account: localStorage.getItem("repcraft-account") };
  });
  expect(left).toEqual({ workouts: 0, account: null });
});
