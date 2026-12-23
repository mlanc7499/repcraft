// Rest-timer notifications, end to end against a running server (npm run dev, with .dev.vars
// setting PUSH_TEST_ENDPOINT_PREFIX=http://localhost:8899/): this script plays the browser's
// push service, decrypts what arrives with the independent http_ece library and verifies the
// VAPID signature.   node test/push.test.mjs [baseUrl]
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const ece = createRequire(import.meta.url)("http_ece");
const BASE = process.argv[2] || "http://localhost:8787";
const ok = (n) => console.log("  ✓", n);

// A "browser" subscription
const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
const auth = crypto.randomBytes(16);
const received = [];
const server = http.createServer((req, res) => {
  const chunks = []; req.on("data", (c) => chunks.push(c));
  req.on("end", () => { received.push({ t: Date.now(), path: req.url, headers: req.headers, body: Buffer.concat(chunks) }); res.writeHead(201); res.end(); });
}).listen(8899);
const sub = (path) => ({ endpoint: `http://localhost:8899/${path}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } });
const post = (p, b) => fetch(BASE + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, json: await r.json() }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const { publicKey } = await (await fetch(BASE + "/v1/push/key")).json();
assert.equal(Buffer.from(publicKey, "base64url").length, 65); ok("public key is published");

let r = await post("/v1/push/schedule", { subscription: { ...sub("x"), endpoint: "https://evil.example/x" }, at: Date.now() + 1000 });
assert.equal(r.status, 400); ok("refuses endpoints that aren't real push services");
r = await post("/v1/push/schedule", { subscription: sub("x"), at: Date.now() + 3 * 3600e3 });
assert.equal(r.status, 400); ok("refuses times more than 2 hours away");

// Scheduled, delivered on time, decryptable, signed
const due = Date.now() + 3000;
r = await post("/v1/push/schedule", { subscription: sub("a"), at: due, title: "Rest is over", body: "Next: Bench Press, set 3" });
assert.equal(r.status, 200);
for (let i = 0; i < 60 && !received.length; i++) await wait(250);
assert.equal(received.length, 1, "notification arrived");
const m = received[0];
const late = m.t - due;
assert.ok(late > -300 && late < 2500, `arrived ${late} ms after the end time`); ok(`sent when the rest ended (${late} ms after)`);
assert.equal(m.headers["content-encoding"], "aes128gcm");
const plain = ece.decrypt(m.body, { version: "aes128gcm", privateKey: ecdh, authSecret: auth.toString("base64url") });
assert.deepEqual(JSON.parse(plain.toString()), { title: "Rest is over", body: "Next: Bench Press, set 3", tag: "rest-timer" }); ok("message decrypts correctly (checked with an independent library)");
const [, jwt, k] = m.headers.authorization.match(/^vapid t=([^,]+), k=(.+)$/);
assert.equal(k, publicKey);
const [h, c, s] = jwt.split(".");
const claims = JSON.parse(Buffer.from(c, "base64url"));
assert.equal(claims.aud, "http://localhost:8899"); assert.ok(claims.exp > Date.now() / 1000);
const jwk = { kty: "EC", crv: "P-256", x: Buffer.from(publicKey, "base64url").subarray(1, 33).toString("base64url"), y: Buffer.from(publicKey, "base64url").subarray(33).toString("base64url") };
assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${c}`), { key: crypto.createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));
ok("VAPID signature verifies");

// Cancel (coming back to the app) means nothing is sent
received.length = 0;
await post("/v1/push/schedule", { subscription: sub("b"), at: Date.now() + 2000 });
r = await post("/v1/push/cancel", { endpoint: sub("b").endpoint });
assert.equal(r.status, 200);
await wait(4000);
assert.equal(received.length, 0); ok("cancelling stops the notification");

// Rescheduling replaces the earlier one (only one pending per phone)
await post("/v1/push/schedule", { subscription: sub("c"), at: Date.now() + 1500 });
await post("/v1/push/schedule", { subscription: sub("c"), at: Date.now() + 3500 });
await wait(6000);
assert.equal(received.length, 1); ok("a new rest timer replaces the pending one");
server.close(); console.log("all passed"); process.exit(0);
