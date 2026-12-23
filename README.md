# Repcraft – free, offline-first workout tracker

Repcraft is a workout tracker you install on your phone from the browser (a Progressive Web App).
It covers what you need in the gym: logging sets, routines, rest timers, supersets, personal records,
analytics, body measurements and progress photos. **Every feature is free**: no subscriptions,
paywalls, ads or limits. All your data stays on your device unless you export it or turn on the
optional cloud sync.

## Features

**Workout logging**
- Start an empty workout, a saved routine, or today's scheduled routine
- Weight × reps, bodyweight reps, weighted or assisted bodyweight, duration, distance + time, weight + distance, floors + time (stair climbers)
- Warm-up, normal, drop and failure sets (tap the set number). Swipe left to delete (with undo). Move sets up or down.
- The "Previous" column shows what you did last time. Ticking an empty set uses those values. Tap "Previous" to copy them in.
- Routine targets (weight, rep ranges such as `8-12`) show as placeholders
- Live duration, volume and set count. PR detection with a trophy badge and toast.
- Rest timer that starts automatically, with per-exercise duration, −15/+15/skip, sound and vibration.
  It stores an absolute end time, so it stays correct after a reload or a locked phone.
- Supersets: colour-grouped. Rest starts after the last exercise in the group.
- Exercise notes, workout notes, replace exercise, drag-and-drop reordering
- **Crash-proof.** The active workout is written to `localStorage` on every keystroke, so a reload or a closed
  app never loses data. A floating bar lets you resume from any tab.
- Finish summary, then edit, duplicate, repeat, save as routine, or share an image of any past workout
- kg/lbs, km/miles, cm/in. Values are stored in metric internally, so switching units is lossless.
- The screen stays awake during a workout (Wake Lock API, where supported)
- **Welcome and setup on first visit:** pitch, step-by-step Add to Home Screen instructions for iPhone Safari,
  other iPhone browsers, Android and desktop, then name, units (imperial by default on US devices) and a look
- **Customize your app** (Settings): 11 looks (Original, Volt, Iron, Zen, Classic, Glow, Lab, Lilac, Sunset,
  Baddie, Latte), plus accent color, body and heading fonts, corner style, all-caps headings and outlined cards.
  Accent colors too hard to read on the current look are disabled. Fonts are bundled with the app, so they work offline.

**Exercise library**: 897 exercises from the public-domain [free-exercise-db](https://github.com/yuhonas/free-exercise-db),
with instructions, primary and secondary muscles, equipment, and photos (loaded online, cached for offline).
Search and filter by muscle, equipment and type. Each exercise has alternatives, history, records and progress
charts. You can create unlimited custom exercises.

**Routines & programs**: unlimited routines and folders, sets and rep ranges, rest presets, notes, supersets,
duplication, a weekly schedule, and four built-in programs (Push/Pull/Legs, Upper/Lower, Full Body 3x, Strength Basics A/B).

**Progress**: weekly and monthly totals (workouts, duration, volume, sets), strength progression (estimated 1RM,
heaviest weight, volume, reps), PR history, exercise frequency, muscle-group distribution, week and day streaks,
a workout calendar, duration trends, monthly and yearly summaries, body weight, body fat and 13 tape measurements,
and progress photos with side-by-side comparison. Every chart uses your real logged data.

**Profile**: photo, name, bio, lifetime stats, milestones and top PRs.

**Data**: full JSON backup and restore (validated, with merge or replace), CSV export, Hevy CSV import,
automatic daily snapshots on the device (last 7 kept), a safety snapshot before every import, and a
persistent-storage request.

**Optional cloud** (your own free Supabase project): sync across devices, plus friends, a feed, likes,
comments and shared routines. See [docs/CLOUD.md](docs/CLOUD.md).

## Quick start (development)

Requirements: Node.js 20+ (22 recommended).

```bash
npm install
npm run dev            # http://localhost:3000
```

The service worker only runs in production builds. To try the installable or offline app locally:

```bash
npm run build          # static export to ./out (+ generates out/sw.js)
npm start              # serves ./out on http://localhost:3000
```

## Install on your iPhone

1. Deploy the app to any HTTPS host (see [docs/DEPLOY.md](docs/DEPLOY.md). GitHub Pages is free and the
   included workflow does it automatically).
2. Open the URL in **Safari** on your iPhone.
3. Tap **Share**, then **Add to Home Screen**, then **Add**.
4. Launch it from the Home Screen icon. It runs full-screen, works offline, and your data is kept in the
   app's own storage. Installed web apps are protected from Safari's 7-day storage eviction.

On Android/Chrome, use the menu and choose **Install app**. On desktop Chrome or Edge, click the install icon in the address bar.

> Tip: data lives on the device. Export a JSON backup now and then (Settings → Backup & export),
> or enable cloud sync.

## Import your Hevy history

In the Hevy app, open Settings and use its export-workouts option to save a CSV (the menu location may change between Hevy versions). In Repcraft go to
**Settings → Import Hevy workout history (CSV)**. You'll see a preview (workouts found, exercises matched,
custom exercises to be created, duplicates skipped) before anything is written. Pounds and miles are converted
automatically. Supersets, set types, RPE and notes are kept. Importing the same file twice won't create
duplicates. Only the file you choose is read. No Hevy servers are contacted.

Note: Hevy's CSV format isn't formally documented. The parser handles the column names and date formats seen in
Hevy exports. If your file fails to import, the error message names the column or date it couldn't read.

## Accounts and sync (optional)
Create a free account in Settings → Account (or "Already have an account? Sign in" on the welcome screen)
to back up your data and sync it across phones. Username and password only, no email; a recovery code is shown once at sign-up.
The server is a small Cloudflare Worker in `worker/`. Details: [docs/SYNC.md](docs/SYNC.md).

## Rest-timer notifications (optional)
Settings → Rest timer notifications alerts you when rest ends while the phone is locked or you're in another app.
On iPhone it works in the Home Screen app (iOS 16.4+). No account needed.

## Body details and calorie estimates
Weight, height, year of birth and sex are asked once during setup (all optional) and editable in Profile → Body.
Weight is stored as body weight entries, so Progress keeps its history. Finished workouts show an *estimated*
calorie burn: MET (Compendium of Physical Activities: 3.5 moderate, 6.0 vigorous) × the person's resting rate
(revised Harris-Benedict) × minutes, or MET × kg × hours with weight only. It ignores heart rate and can be off by 30% or more.

## Apple Health (optional, iPhone)
Settings → Apple Health walks you through making a 3-step Apple Shortcut ("Repcraft to Health") once.
After that, finished workouts get a "Send to Apple Health" button that logs a Traditional Strength Training
workout of the same length. Web apps can't write to Health directly; this is the free way around it.

## Privacy

There are no accounts. Everything a person logs is stored only in their own browser's database (IndexedDB) on
their own device, so one person's workouts, profile and settings are never visible to anyone else using the app.
The site itself contains no user data. The optional cloud module stays off unless Supabase variables are set at
build time.

## Testing

```bash
npm run lint           # TypeScript type-check
npm test               # Vitest unit tests (analytics, units, timer, store, DB, backup, import, search)
npm run build && npm run test:e2e   # Playwright on an iPhone 13 viewport + desktop
```

The E2E suite covers the full gym flow, reload persistence, the rest timer, supersets, editing and duplicating,
unit conversion, routines and programs, the exercise library and custom exercises, analytics, measurements,
photos, Hevy import, CSV/JSON export, offline mode via the service worker, and mobile layout checks.

## Project structure

```
src/
  app/                 routes (static export; detail pages use ?id= query params)
    page.tsx           Home: week overview + workout feed
    workout/           Workout tab; workout/active = live logger
    workouts/view|edit completed workout detail / editor
    routine/edit       routine builder
    programs/          templates + weekly schedule
    exercises/, exercise/  library + exercise detail
    progress/          analytics, measurements, photos, calendar
    profile/, settings/, social/
  components/          UI (ui/ = shadcn-style primitives on Radix), workout logger, charts
  lib/
    db.ts              Dexie schema & migrations
    repo.ts            data access (CRUD, previous sets, seeding)
    analytics.ts       pure statistics functions (unit tested)
    backup.ts          JSON backup/restore (zod-validated), snapshots, CSV export
    hevy-import.ts     CSV import
    cloud/             optional Supabase sync & social
  store/               Zustand stores (active workout, rest timer, settings)
  data/                exercise dataset + program templates
scripts/               dataset builder, icon generator, service-worker generator
supabase/schema.sql    optional cloud schema with row-level security
docs/                  DATABASE.md, DEPLOY.md, CLOUD.md
```

## Tech stack

Next.js 16 (static export) · TypeScript · Tailwind CSS 4 · shadcn/ui-style components (Radix primitives + CVA) ·
Lucide icons · Dexie (IndexedDB) · Zustand · Recharts · dnd-kit · Zod · Sonner · Vitest · Playwright.
Optional: Supabase.

## Known limitations

- **Rest timer alerts in the background:** web apps can't reliably schedule notifications while suspended
  (on iOS in particular). The timer is always correct when you return, but the sound or vibration only plays if
  the app is open. Haptics use the Vibration API (Android), or the iOS 17.4+ switch-haptic technique, where available.
- **Exercise images** load from GitHub on first view, so they need a connection once. They're cached for offline use
  after that. The app shows a monogram when an image isn't available.
- **Cloud sync** merges whole snapshots (newest `updatedAt` wins per item). Deletions on one device aren't
  propagated as deletions to the others. It hasn't been tested against a live Supabase project in this
  repository's CI. See docs/CLOUD.md.

## Licenses

App code: MIT. Exercise data and images: free-exercise-db (The Unlicense, public domain). Icons: Lucide (ISC).
The name, logo and artwork are original. Repcraft is not affiliated with Hevy.
