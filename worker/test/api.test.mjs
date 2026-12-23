// End-to-end checks against a running server: node test/api.test.mjs [baseUrl]
import assert from "node:assert/strict";
const BASE = process.argv[2] || "http://localhost:8787";
const u = (n) => `t${Date.now().toString(36)}${n}`;
async function call(method, path, body, token) {
  const r = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
}
const ok = (name) => console.log("  ✓", name);

const alice = u("a"), bob = u("b");
let r = await call("POST", "/v1/signup", { username: alice, password: "short" });
assert.equal(r.status, 400); ok("rejects short passwords");
r = await call("POST", "/v1/signup", { username: "a b", password: "longenough1" });
assert.equal(r.status, 400); ok("rejects bad usernames");

r = await call("POST", "/v1/signup", { username: alice.toUpperCase(), password: "correct horse 1" });
assert.equal(r.status, 200); assert.equal(r.json.username, alice); assert.match(r.json.recoveryCode, /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/);
const aRecovery = r.json.recoveryCode; let aTok = r.json.token; ok("sign-up returns a token and recovery code; usernames are lower-cased");
r = await call("POST", "/v1/signup", { username: alice, password: "another pass" });
assert.equal(r.status, 409); ok("duplicate usernames are refused");

r = await call("POST", "/v1/signup", { username: bob, password: "bobs password" });
const bTok = r.json.token;

r = await call("GET", "/v1/me", null, aTok); assert.equal(r.json.username, alice); ok("/me with token");
r = await call("GET", "/v1/me"); assert.equal(r.status, 401);
r = await call("GET", "/v1/sync?since=0", null, "f".repeat(64)); assert.equal(r.status, 401); ok("no or fake token is refused");

// push / pull
r = await call("POST", "/v1/sync", { changes: [
  { kind: "workout", id: "w1", data: { name: "Push day", sets: 12 }, updatedAt: 1 },
  { kind: "routine", id: "r1", data: { name: "Day 1" }, updatedAt: 1 },
  { kind: "profile", id: "profile", data: { name: "Alice" } },
] }, aTok);
assert.equal(r.status, 200); assert.equal(r.json.rev, 3); ok("push assigns revisions");
r = await call("GET", "/v1/sync?since=0", null, aTok);
assert.equal(r.json.records.length, 3); assert.deepEqual(r.json.records.map((x) => x.rev), [1, 2, 3]); assert.equal(r.json.rev, 3); ok("pull returns everything in order");
r = await call("GET", "/v1/sync?since=3", null, aTok); assert.equal(r.json.records.length, 0); ok("pull since latest is empty");

// isolation
r = await call("GET", "/v1/sync?since=0", null, bTok); assert.equal(r.json.records.length, 0); ok("another account sees none of it");
r = await call("POST", "/v1/sync", { changes: [{ kind: "workout", id: "w1", data: { name: "Bob's own" } }] }, bTok);
r = await call("GET", "/v1/sync?since=0", null, aTok); assert.equal(r.json.records.find((x) => x.id === "w1").data.name, "Push day"); ok("same item id in another account doesn't touch this one");

// update + tombstone
r = await call("POST", "/v1/sync", { changes: [{ kind: "workout", id: "w1", data: { name: "Push day (edited)" } }, { kind: "routine", id: "r1", deleted: true }] }, aTok);
r = await call("GET", "/v1/sync?since=3", null, aTok);
assert.equal(r.json.records.length, 2);
assert.equal(r.json.records.find((x) => x.id === "w1").data.name, "Push day (edited)");
assert.equal(r.json.records.find((x) => x.id === "r1").deleted, true); ok("edits and deletions reach other devices");

// validation
r = await call("POST", "/v1/sync", { changes: [{ kind: "nope", id: "x", data: 1 }] }, aTok); assert.equal(r.status, 400); ok("unknown item types refused");
r = await call("POST", "/v1/sync", { changes: [{ kind: "photo", id: "big", data: "x".repeat(2_000_000) }] }, aTok); assert.equal(r.status, 413); ok("oversized items refused");

// paging
const many = Array.from({ length: 200 }, (_, i) => ({ kind: "measurement", id: `m${i}`, data: { v: i } }));
await call("POST", "/v1/sync", { changes: many }, aTok);
await call("POST", "/v1/sync", { changes: many.slice(0, 50).map((c) => ({ ...c, id: c.id + "b" })) }, aTok);
let since = 0, got = 0, pages = 0;
for (;;) { r = await call("GET", `/v1/sync?since=${since}`, null, aTok); got += r.json.records.length; since = r.json.rev; pages++; if (!r.json.more) break; }
assert.equal(got, 3 + 250); assert.ok(pages >= 2); ok(`paging works (${got} items, ${pages} pages)`);

// login, wrong password, lockout
r = await call("POST", "/v1/login", { username: alice, password: "wrong" }); assert.equal(r.status, 401);
r = await call("POST", "/v1/login", { username: "nobody-here", password: "wrong" }); assert.equal(r.status, 401);
assert.equal(r.json.error, "Wrong username or password."); ok("same error for wrong password and unknown user");
r = await call("POST", "/v1/login", { username: alice, password: "correct horse 1" }); assert.equal(r.status, 200); const aTok2 = r.json.token; ok("login");

// recovery
r = await call("POST", "/v1/recover", { username: alice, recoveryCode: "AAAA-AAAA-AAAA-AAAA", newPassword: "new password 9" }); assert.equal(r.status, 401); ok("wrong recovery code refused");
r = await call("POST", "/v1/recover", { username: alice, recoveryCode: aRecovery.toLowerCase().replace(/-/g, " "), newPassword: "new password 9" });
assert.equal(r.status, 200); assert.notEqual(r.json.recoveryCode, aRecovery); aTok = r.json.token; ok("recovery code resets the password and issues a new code");
r = await call("GET", "/v1/me", null, aTok2); assert.equal(r.status, 401); ok("recovery signs out every other device");
r = await call("POST", "/v1/recover", { username: alice, recoveryCode: aRecovery, newPassword: "again pass 1" }); assert.equal(r.status, 401); ok("old recovery code no longer works");
r = await call("POST", "/v1/login", { username: alice, password: "new password 9" }); assert.equal(r.status, 200); ok("new password works");

// lockout (bob)
for (let i = 0; i < 10; i++) await call("POST", "/v1/login", { username: bob, password: "nope nope" });
r = await call("POST", "/v1/login", { username: bob, password: "bobs password" }); assert.equal(r.status, 429); ok("10 wrong passwords lock the account for 15 minutes");

// logout + delete
r = await call("POST", "/v1/logout", null, aTok); assert.equal(r.status, 200);
r = await call("GET", "/v1/me", null, aTok); assert.equal(r.status, 401); ok("logout ends the session");
r = await call("POST", "/v1/login", { username: alice, password: "new password 9" }); aTok = r.json.token;
r = await call("DELETE", "/v1/account", null, aTok); assert.equal(r.status, 200);
r = await call("POST", "/v1/login", { username: alice, password: "new password 9" }); assert.equal(r.status, 401);
r = await call("POST", "/v1/signup", { username: alice, password: "fresh start 1" });
r = await call("GET", "/v1/sync?since=0", null, r.json.token); assert.equal(r.json.records.length, 0); ok("deleting an account removes all of its data");

// CORS
let res = await fetch(BASE + "/v1/health", { headers: { Origin: "https://mlanc7499.github.io" } });
assert.equal(res.headers.get("access-control-allow-origin"), "https://mlanc7499.github.io");
res = await fetch(BASE + "/v1/health", { headers: { Origin: "https://evil.example" } });
assert.equal(res.headers.get("access-control-allow-origin"), null); ok("only the Repcraft site may call it from a browser");
console.log("all passed");
