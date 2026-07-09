import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ReadingPosition } from '../../models/ReadingPosition';

interface StoredPosition extends ReadingPosition {
  /** false = written locally but not yet confirmed synced to Supabase — retried via flushPendingSyncs(). */
  synced: boolean;
}

interface PositionSyncDB extends DBSchema {
  positions: {
    key: string; // bookId
    value: StoredPosition;
  };
}

let dbPromise: Promise<IDBPDatabase<PositionSyncDB>> | null = null;

function getDb(): Promise<IDBPDatabase<PositionSyncDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PositionSyncDB>('aethel-position-sync', 1, {
      upgrade(db) {
        db.createObjectStore('positions', { keyPath: 'bookId' });
      },
    });
  }
  return dbPromise;
}

export async function getLocalPosition(bookId: string): Promise<StoredPosition | undefined> {
  const db = await getDb();
  return db.get('positions', bookId);
}

export async function setLocalPosition(position: ReadingPosition, synced: boolean): Promise<void> {
  const db = await getDb();
  await db.put('positions', { ...position, synced });
}

export async function markSynced(bookId: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get('positions', bookId);
  if (existing) await db.put('positions', { ...existing, synced: true });
}

export async function listUnsyncedPositions(): Promise<StoredPosition[]> {
  const db = await getDb();
  const all = await db.getAll('positions');
  return all.filter((p) => !p.synced);
}
