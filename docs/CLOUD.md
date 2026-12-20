# Optional cloud sync & social (Supabase)

Repcraft works fully without an account. This module is **off by default**. It's only compiled in when both
Supabase variables are set at build time, and nothing in the core app depends on it.

What it adds:
- **Sync**: sign in with an email magic link. "Sync now" uploads a JSON snapshot of your data and merges the snapshot
  stored in the cloud, matching by `id` with the newest `updatedAt` winning.
- **Social**: a username, following other users, a feed of workout summaries you choose to share, likes, comments,
  and sharing routines that friends can copy.

## Setup (Supabase free tier)

1. Create a project at supabase.com.
2. Open **SQL Editor**, paste `supabase/schema.sql` and run it. It creates `user_backups`, `profiles`, `follows`,
   `posts`, `likes`, `comments` and `shared_routines`, with **row-level security** on every table: you can only write your
   own rows, and you only see posts from yourself and people you follow.
3. Go to **Authentication → URL configuration** and add your deployed URL (for example `https://you.github.io/repcraft/`) to
   the redirect URLs.
4. Under **Project Settings → API**, copy the Project URL and the `anon` public key.
5. Build with them:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ... npm run build
   ```
   For the GitHub Pages workflow, add these as repository **Variables** (Settings → Secrets and variables → Actions →
   Variables). The anon key is designed to be public, and RLS is what protects the data.

The Social tab and the cloud section in Settings now appear.

## Status and limitations

- The client code (`src/lib/cloud/index.ts`) and SQL were written against the documented supabase-js v2 API, and they
  compile and type-check. They **have not been tested end-to-end against a live Supabase project**. Expect
  that you may need small fixes on first setup. The automated test suite covers the app with the cloud module disabled.
- Sync merges snapshots, and deletions aren't propagated. A workout deleted on phone A comes back from the
  cloud snapshot if phone B still has it. Delete it on both devices, or use "Replace" import.
- Progress photos aren't uploaded to the cloud, by design.
