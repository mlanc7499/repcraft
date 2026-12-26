# Accounts and sync

Accounts are optional. Without one, everything stays on the device, exactly as before.

## How it works
- **Server:** `worker/` is a Cloudflare Worker with a D1 (SQLite) database, live at
  `https://repcraft-sync.repcraft-sync.workers.dev`. Both are on Cloudflare's free tier.
- **Accounts:** username and password. No email is stored. Passwords are hashed with PBKDF2-SHA256 (100k iterations).
  On sign-up you get a one-time **recovery code**, the only way to reset a forgotten password.
  10 wrong passwords lock the account for 15 minutes.
- **Sessions:** random 256-bit tokens. Only their SHA-256 hash is stored on the server. A session expires after 180 days unused.
  Resetting the password signs out every device.
- **Privacy:** every row is keyed by the account's user id. Every query filters on the id taken from
  the session token, never from the request, so one account can't read or write another's data.
  Deleting an account deletes all of its rows.
- **What syncs:** workouts, routines, folders, custom exercises, measurements, progress photos
  (each under ~1.9 MB), profile, and settings (look, units, timers). The built-in exercise library isn't synced; it ships with the app.
- **Conflicts:** last edit wins, per item. A local edit that hasn't synced yet is never overwritten by a pull.
- **When:** on app open, when the app returns to the foreground, when the connection comes back, and 3 s after any change.
  It also runs from Settings → Account → Sync now.

## Rest-timer notifications
Optional, and no account needed: Settings → Workout → Rest timer notifications, or the bell on the rest timer bar.
The notification is booked with the server as soon as a rest starts (while the phone is surely awake and online),
and booked again on leaving the app if the time changed. While the app is on screen it's cancelled about 2 seconds
before the rest ends, so you aren't pinged on top of the in-app timer; skipping the rest cancels it. One Durable Object per push subscription holds at most one pending
notification and fires it with an alarm. It stores only the browser's anonymous push address, the time and the text,
and deletes them once sent. Messages are encrypted (RFC 8291) and signed with VAPID (RFC 8292).
Only real push services (Apple, Google, Mozilla, Microsoft) are accepted as endpoints.
On iPhone this needs the Home Screen app on iOS 16.4 or later.

The VAPID private key is a Worker secret (`wrangler secret put VAPID_PRIVATE_JWK`); the public key is in `wrangler.toml`.

## AI meal estimates

`POST /v1/ai/meal` with `{ messages: [{ role, content }], image? }` returns `{ reply, items: [{ name, portion, kcal, protein, carbs, fat }] }`. No account needed; only requests from the app's own origins are accepted. The server passes the conversation to Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast` for text, `@cf/meta/llama-4-scout-17b-16e-instruct` for a photo), checks and clamps the numbers, and stores nothing except a daily request count per SHA-256 of the day and caller address (table `ai_usage`, rows from earlier days deleted). Limits: 40 estimates per address per day, 1,500 in total per day, so the account's free Workers AI allowance isn't run out by one person. The app always shows estimates as editable before anything is logged, and manual entry works offline. Parsing checks: `npx tsx test/meal-parse.test.ts`.

## Updates
Each build writes `version.json` (the git commit). The app checks it on start, whenever it comes back to the
foreground, and every 15 minutes. If the server has a newer build, a bar across the top says "Update available"
while the new version downloads, then "Update ready" with an Update button. Settings → App shows the version
and has Check for updates. `version.json` is never cached by the service worker.

## Working on the server
```
cd worker && npm install
npm run migrate:local && npm run dev      # local server on :8787
node test/api.test.mjs                    # 25 end-to-end checks (pass a URL to test another server)
node test/push.test.mjs                   # notifications: needs .dev.vars with VAPID_PRIVATE_JWK and PUSH_TEST_ENDPOINT_PREFIX=http://localhost:8899/
npm run migrate:remote && npm run deploy  # needs CLOUDFLARE_API_TOKEN
```
To build the app against another server, set `NEXT_PUBLIC_SYNC_URL` at build time,
and add that site's origin to `ALLOWED_ORIGINS` in `worker/wrangler.toml`.
