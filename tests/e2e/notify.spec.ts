import { test, expect, type Page } from "@playwright/test";
import { SYNC } from "./fake-sync";
import { addExercise, logSet, startEmpty } from "./helpers";

const FAKE_SUB = { endpoint: "https://web.push.apple.com/fake-device", keys: { p256dh: "BPk", auth: "au" } };

/** Pretends to be the Home Screen app with push support; the browser's push service is faked. */
async function asHomeScreenApp(page: Page) {
  await page.addInitScript((sub) => {
    Object.defineProperty(Navigator.prototype, "standalone", { get: () => true });
    Notification.requestPermission = async () => "granted";
    PushManager.prototype.getSubscription = async () => null;
    PushManager.prototype.subscribe = async () => ({ toJSON: () => sub }) as unknown as PushSubscription;
  }, FAKE_SUB);
}
function setVisibility(page: Page, state: "hidden" | "visible") {
  return page.evaluate((s) => {
    Object.defineProperty(document, "visibilityState", { get: () => s, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

test("rest timer notification is scheduled when leaving the app and cancelled on return", async ({ page }) => {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  await page.route(`${SYNC}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/push/key") return route.fulfill({ json: { publicKey: "BG2ymBhg4G5d2fVgXyweaUSJYhe8QbAWPw_suRhfzBbLp7-wg90cA_eQP4Cxp0hrPEswiev1rCfD8AHFFkn9Bas" } });
    calls.push({ path, body: JSON.parse(route.request().postData() || "{}") });
    return route.fulfill({ json: { ok: true } });
  });
  await asHomeScreenApp(page);
  await page.goto("/settings/");
  await page.getByTestId("rest-notify").click();
  await expect(page.getByText("Notifications on")).toBeVisible();
  await expect(page.getByTestId("rest-notify")).toBeChecked();

  // No timer running: leaving the app schedules nothing.
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  expect(calls).toHaveLength(0);

  await startEmpty(page);
  await addExercise(page, "bench press");
  await logSet(page, 0, 0, "60", "8"); // starts the rest timer
  const endsAt = await page.evaluate(() => JSON.parse(localStorage.getItem("repcraft-rest-timer")!).state.endsAt);
  expect(endsAt).toBeGreaterThan(Date.now());

  // Booked the moment the rest starts, so it works even if the phone locks before the page can react.
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].path).toBe("/v1/push/schedule");
  expect(calls[0].body).toMatchObject({ subscription: FAKE_SUB, at: endsAt, title: "Rest is over" });
  expect(String(calls[0].body.body)).toContain("Bench Press");

  // Leaving the app doesn't book it twice; coming back cancels it.
  await setVisibility(page, "hidden");
  await page.waitForTimeout(300);
  expect(calls).toHaveLength(1);
  await setVisibility(page, "visible");
  await expect.poll(() => calls.length).toBe(2);
  expect(calls[1]).toEqual({ path: "/v1/push/cancel", body: { endpoint: FAKE_SUB.endpoint } });
  // Leaving again books it again.
  await setVisibility(page, "hidden");
  await expect.poll(() => calls.length).toBe(3);
  expect(calls[2].path).toBe("/v1/push/schedule");
  await setVisibility(page, "visible");
  await expect.poll(() => calls.length).toBe(4);
  // Skipping the rest while away cancels the booking.
  await setVisibility(page, "hidden");
  await expect.poll(() => calls.length).toBe(5);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect.poll(() => calls.length).toBe(6);
  expect(calls[5].path).toBe("/v1/push/cancel");
  await setVisibility(page, "visible");

  // Turning it off stops it.
  await page.goto("/settings/");
  await page.getByTestId("rest-notify").click();
  await expect(page.getByTestId("rest-notify")).not.toBeChecked();
});

test("in Safari (not the Home Screen app) the switch explains what to do", async ({ page }) => {
  await page.goto("/settings/");
  await expect(page.getByTestId("rest-notify-sub")).toHaveText("Open Repcraft from your Home Screen to use this");
  await expect(page.getByTestId("rest-notify")).toBeDisabled();
});

test("a push from the server shows the notification", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await page.goto("/");
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  // Some headless builds (e.g. CI's) can't display notifications at all; nothing to test there.
  const canNotify = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    try { await reg.showNotification("probe", { tag: "probe" }); } catch { return false; }
    const n = await reg.getNotifications({ tag: "probe" });
    n.forEach((x) => x.close());
    return n.length > 0;
  });
  test.skip(!canNotify, "This browser build can't display notifications");
  const cdp = await context.newCDPSession(page);
  await cdp.send("ServiceWorker.enable");
  const regId = await new Promise<string>((resolve) => {
    cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => { const r = e.registrations.find((x) => x.scopeURL === scope); if (r) resolve(r.registrationId); });
  });
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(scope).origin, registrationId: regId, data: JSON.stringify({ title: "Rest is over", body: "Bench Press: time for your next set.", tag: "rest-timer" }) });
  await expect.poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title} | ${n.body}`))).toEqual(["Rest is over | Bench Press: time for your next set."]);
});

test("the rest timer offers to turn notifications on, once", async ({ page }) => {
  const calls: string[] = [];
  await page.route(`${SYNC}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/push/key") return route.fulfill({ json: { publicKey: "BG2ymBhg4G5d2fVgXyweaUSJYhe8QbAWPw_suRhfzBbLp7-wg90cA_eQP4Cxp0hrPEswiev1rCfD8AHFFkn9Bas" } });
    calls.push(path);
    return route.fulfill({ json: { ok: true } });
  });
  await asHomeScreenApp(page);
  await startEmpty(page);
  await addExercise(page, "bench press");
  await logSet(page, 0, 0, "60", "8");
  await page.getByTestId("rest-notify-ask").click();
  await expect(page.getByText("even with the phone locked")).toBeVisible();
  await expect(page.getByTestId("rest-notify-ask")).toHaveCount(0);
  await expect.poll(() => calls).toContain("/v1/push/schedule");
  await page.goto("/settings/");
  await expect(page.getByTestId("rest-notify")).toBeChecked();
});
