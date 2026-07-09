-- Aethel: reading_positions table + row-level security.
-- Run this once in your Supabase project's SQL editor (or via `supabase db push`).
--
-- Only reading *position* syncs to Supabase — books themselves stay on-device
-- in IndexedDB (AETHEL_SPEC.md constraint #4). A future Flutter mobile app is
-- expected to reuse this exact schema (Appendix A) — keep it platform-neutral.

create table if not exists reading_positions (
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id text not null,
  char_offset integer not null,
  chapter_index integer not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

alter table reading_positions enable row level security;

-- Each policy is scoped to auth.uid() so a user can only ever read/write
-- their own rows — verified in Checkpoint 7 by attempting cross-account access.
create policy "select own reading positions"
  on reading_positions for select
  using (auth.uid() = user_id);

create policy "insert own reading positions"
  on reading_positions for insert
  with check (auth.uid() = user_id);

create policy "update own reading positions"
  on reading_positions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "delete own reading positions"
  on reading_positions for delete
  using (auth.uid() = user_id);

-- RLS policies only filter *rows* — Postgres still requires baseline table
-- privileges before it even evaluates them. Only `authenticated` gets them
-- (not `anon`): every sync call in PositionSync.ts already checks the user is
-- signed in first, so anonymous requests have no legitimate reason to touch
-- this table at all.
grant select, insert, update, delete on table reading_positions to authenticated;
