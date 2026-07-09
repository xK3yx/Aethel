import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DictionaryEntry } from './Dictionary';

interface CachedLookup {
  word: string;
  /** null = a previously-confirmed "not found" result, cached so we don't re-hit the API for known-bad words. */
  entry: DictionaryEntry | null;
  cachedAt: string;
}

interface DictionaryCacheDB extends DBSchema {
  lookups: {
    key: string;
    value: CachedLookup;
  };
}

// Separate small database from BookStore's — dictionary cache is unrelated
// to book/file storage and has no schema coupling to it, so it doesn't need
// to share a version bump path.
let dbPromise: Promise<IDBPDatabase<DictionaryCacheDB>> | null = null;

function getDb(): Promise<IDBPDatabase<DictionaryCacheDB>> {
  if (!dbPromise) {
    dbPromise = openDB<DictionaryCacheDB>('aethel-dictionary-cache', 1, {
      upgrade(db) {
        db.createObjectStore('lookups', { keyPath: 'word' });
      },
    });
  }
  return dbPromise;
}

/** Returns undefined if never cached, null if cached as "not found", or the entry. */
export async function getCached(word: string): Promise<DictionaryEntry | null | undefined> {
  const db = await getDb();
  const cached = await db.get('lookups', word);
  return cached?.entry;
}

export async function setCached(word: string, entry: DictionaryEntry | null): Promise<void> {
  const db = await getDb();
  await db.put('lookups', { word, entry, cachedAt: new Date().toISOString() });
}
