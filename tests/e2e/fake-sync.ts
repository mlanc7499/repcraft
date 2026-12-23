import type { Route } from "@playwright/test";

// A stand-in for the sync server (worker/) so these tests never touch the live one.
// worker/test/api.test.mjs tests the real server.
export const SYNC = "https://repcraft-sync.repcraft-sync.workers.dev";
export type Rec = { kind: string; id: string; data: unknown; deleted: boolean; rev: number; updatedAt: number };
export function fakeServer() {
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


