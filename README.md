# Aethel

A personal digital library that reads your PDFs and EPUBs aloud — chapter
summaries, tap-to-define vocabulary, tone presets, a sleep timer, and
cross-device reading-position sync. Fully client-side; books never leave your
device.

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

## Project layout

See `AETHEL_SPEC.md` for the full build spec and `PROGRESS.md` for a running
log of what's been built, key decisions, and known limitations per phase.
