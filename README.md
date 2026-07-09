# Aethel

A personal digital library that reads your PDFs and EPUBs aloud — chapter
summaries, tap-to-define vocabulary, tone presets, a sleep timer, and
cross-device reading-position sync. Fully client-side; books never leave your
device. 100% free to build, deploy, and run.

## Setup

```bash
npm install
npm run dev
```

That's it for local-only use — the library, playback, vocabulary, and
summaries all work fully offline with no configuration. Sign-in and
cross-device position sync are optional and need Supabase (below).

## Supabase setup (optional — for cross-device sync)

Aethel syncs only your reading *position* (chapter + character offset) to
Supabase, never your books. Skip this section if you don't need sync across
devices.

1. Create a free project at [supabase.com](https://supabase.com).
2. In the project's SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql).
   It creates the `reading_positions` table with row-level security so each
   user can only read/write their own rows.
3. Copy `.env.example` to `.env` and fill in your project's URL and anon/
   publishable key (Project Settings → API):
   ```
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
   ```
4. Restart `npm run dev` (Vite only reads `.env` at server start).

Sign-in uses passwordless email magic links — no password to manage. Signing
out (or never signing in) doesn't lose anything: the local library keeps
working exactly the same, and unsynced positions queue locally until you
sign in again.

**Free Supabase projects pause after ~7 days of inactivity** and need to be
manually resumed from the project dashboard if sync stops working.

## Deployment (free static hosting)

Aethel is a static SPA — `npm run build` produces a `dist/` folder you can
host anywhere that serves static files. Client-side routing (React Router)
needs the host to fall back to `index.html` for unknown paths; the repo
already includes the config for these three free options:

### Cloudflare Pages
1. Connect the repo (or run `npx wrangler pages deploy dist`).
2. Build command: `npm run build`. Output directory: `dist`.
3. SPA fallback is handled by [`public/_redirects`](public/_redirects)
   (copied into `dist/` automatically), no extra config needed.
4. Add `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` as environment variables
   in the Pages project settings if you want sync in the deployed build.

### Vercel
1. Import the repo, or run `npx vercel --prod`.
2. Framework preset: Vite. Build command: `npm run build`. Output: `dist`.
3. SPA fallback is handled by [`vercel.json`](vercel.json)'s rewrite rule.
4. Add the same two env vars in Project Settings → Environment Variables.

### GitHub Pages
1. `npm run build`, then deploy the `dist/` folder (e.g. via the
   `peaceiris/actions-gh-pages` GitHub Action, or `git subtree push` to a
   `gh-pages` branch).
2. GitHub Pages has no server-side rewrite support, so SPA fallback uses the
   [spa-github-pages](https://github.com/rafgraph/spa-github-pages) redirect
   trick — already wired up via [`public/404.html`](public/404.html) and the
   decode script in `index.html`.
3. **If deploying to a project page** (`username.github.io/aethel/`, not a
   root user/org page), you need two changes before building: set
   `pathSegmentsToKeep = 1` in `public/404.html`, and add `base: '/aethel/'`
   to `vite.config.ts`.
4. Env vars must be baked in at build time (`.env` present when you run
   `npm run build`) since GitHub Pages can't inject them at runtime.

## Known limitations

- **Web Speech voices vary by browser and OS**, and delivery quality is
  entirely device-dependent — Aethel picks a sensible default (matching the
  book's detected language where possible) but can't guarantee any specific
  voice is available.
- **No true background audio on the web.** Backgrounding or locking the
  device suspends playback — this is a platform limitation of the Web Speech
  API, not a bug, and is the reason a future native (Flutter) app is planned.
- **Tone presets are parameter approximations, not neural/emotional TTS.**
  Calm/Academic/Dramatic/Neutral map to concrete rate/pitch/pause values —
  the Web Speech API cannot produce genuine emotional delivery, and Aethel
  never claims otherwise in its UI or code.
- **Books live in browser storage (IndexedDB).** Clearing your browser's site
  data wipes your local library. Only reading *position* is backed up, and
  only if you've signed in to sync.
- **Free Supabase projects pause after ~7 days of inactivity** and need to be
  manually resumed from the Supabase dashboard before sync will work again.

## Project layout

See `AETHEL_SPEC.md` for the full build spec and `PROGRESS.md` for a running
log of what's been built, key decisions, and known limitations per phase.
