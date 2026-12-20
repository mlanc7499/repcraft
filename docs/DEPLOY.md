# Deployment

`npm run build` produces a fully static site in `out/`: HTML, JS, CSS, icons, manifest and the generated
service worker `sw.js`. There's no server code, so any static host works. **HTTPS is required** for the service
worker and for "Add to Home Screen" to install a real offline app. `localhost` is exempt.

Build-time environment variables (all optional, see `.env.example`):

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_BASE_PATH` | Set when serving from a sub-path, e.g. `/repcraft` for `https://you.github.io/repcraft/` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Turn on the optional cloud features (docs/CLOUD.md) |

## GitHub Pages (free, automated)

1. Push the repository to GitHub.
2. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Push to `main`. `.github/workflows/deploy.yml` runs type-check, unit tests, build and the Playwright suite,
   then publishes `out/` with `NEXT_PUBLIC_BASE_PATH=/<repo-name>`.
4. The app is at `https://<user>.github.io/<repo-name>/`.

For a user site (`<user>.github.io`) or a custom domain, remove the `NEXT_PUBLIC_BASE_PATH` line from the workflow.

## Netlify / Cloudflare Pages / Vercel

- Build command: `npm run build`
- Output / publish directory: `out`
- Node version: 20 or newer

Each of them provides HTTPS automatically.

## Any other host

```bash
npm ci && npm run build
# upload the contents of out/ to your web server or bucket
```

Recommended response headers: serve `sw.js` with `Cache-Control: no-cache` so updates are picked up quickly.
Everything under `_next/static/` is content-hashed and can be cached forever.

## Updates

Each build gets a new service-worker version (a hash of the file list and the SW template). When the app is opened online, the
new worker precaches the new files in the background and takes over. The new version appears the next time the app
is opened or reloaded. User data in
IndexedDB is untouched. Schema migrations run automatically (docs/DATABASE.md).

## Run on your LAN for testing (no deployment)

```bash
npm run build && npm start          # http://<your-computer-ip>:3000
```

Your iPhone can open this over plain HTTP, but iOS won't run the service worker over HTTP. You get the app, but
not offline mode. For a proper test on a phone, deploy to an HTTPS host or use an HTTPS tunnel.
