import type { ReadingPosition } from '../../models/ReadingPosition';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  getLocalPosition,
  setLocalPosition,
  markSynced,
  listUnsyncedPositions,
} from './PositionSyncStore';

interface ReadingPositionRow {
  book_id: string;
  chapter_index: number;
  char_offset: number;
  updated_at: string;
}

function rowToPosition(row: ReadingPositionRow): ReadingPosition {
  return {
    bookId: row.book_id,
    chapterIndex: row.chapter_index,
    charOffset: row.char_offset,
    updatedAt: row.updated_at,
  };
}

async function getSignedInUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

async function pushToSupabase(position: ReadingPosition): Promise<boolean> {
  if (!supabase) return false;
  const userId = await getSignedInUserId();
  if (!userId) return false;
  const { error } = await supabase.from('reading_positions').upsert({
    user_id: userId,
    book_id: position.bookId,
    chapter_index: position.chapterIndex,
    char_offset: position.charOffset,
    updated_at: position.updatedAt,
  });
  return !error;
}

/**
 * Offline-first: writes locally first (so the app never blocks on network),
 * then best-effort pushes to Supabase if configured, signed in, and online.
 * A failed push just leaves the row marked unsynced for flushPendingSyncs()
 * to retry later — never throws, since losing a sync attempt shouldn't
 * interrupt reading.
 */
export async function savePosition(position: ReadingPosition): Promise<void> {
  await setLocalPosition(position, false);
  try {
    if (await pushToSupabase(position)) {
      await markSynced(position.bookId);
    }
  } catch {
    // Stays queued; retried by flushPendingSyncs() (called on reconnect/sign-in).
  }
}

/** Retries any positions that were saved locally but never confirmed synced. */
export async function flushPendingSyncs(): Promise<void> {
  if (!isSupabaseConfigured) return;
  const pending = await listUnsyncedPositions();
  for (const position of pending) {
    try {
      if (await pushToSupabase(position)) {
        await markSynced(position.bookId);
      }
    } catch {
      // Leave it queued; next flush (or the next savePosition call) retries again.
    }
  }
}

/**
 * Resolves the position to resume a book from. Reconciliation is simple
 * last-write-wins by `updatedAt` — the more recently-updated of the local and
 * remote copies wins. Good enough for v1 (a single reader account, not
 * concurrent multi-device editing of the same sentence); a real CRDT/merge
 * strategy would be overkill here.
 */
export async function loadPosition(bookId: string): Promise<ReadingPosition | null> {
  const local = await getLocalPosition(bookId);

  if (!supabase) return local ?? null;
  const userId = await getSignedInUserId();
  if (!userId) return local ?? null;

  try {
    const { data, error } = await supabase
      .from('reading_positions')
      .select('book_id, chapter_index, char_offset, updated_at')
      .eq('user_id', userId)
      .eq('book_id', bookId)
      .maybeSingle();

    if (error || !data) return local ?? null;

    const remote = rowToPosition(data as ReadingPositionRow);
    if (!local || new Date(remote.updatedAt) > new Date(local.updatedAt)) {
      await setLocalPosition(remote, true);
      return remote;
    }
    return local;
  } catch {
    // Offline or request failed — fall back to whatever's cached locally.
    return local ?? null;
  }
}
