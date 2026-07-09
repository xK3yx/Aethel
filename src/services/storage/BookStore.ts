import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Book } from '../../models/Book';

interface StoredFile {
  id: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
}

interface AethelDB extends DBSchema {
  books: {
    key: string;
    value: Book;
  };
  files: {
    key: string;
    value: StoredFile;
  };
}

const DB_NAME = 'aethel';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<AethelDB>> | null = null;

function getDb(): Promise<IDBPDatabase<AethelDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AethelDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('books', { keyPath: 'id' });
        db.createObjectStore('files', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

/** Stores the parsed Book plus the original uploaded file (kept for potential re-parse/export later). */
export async function addBook(book: Book, file: File): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['books', 'files'], 'readwrite');
  await Promise.all([
    tx.objectStore('books').put(book),
    tx.objectStore('files').put({
      id: book.id,
      fileName: file.name,
      mimeType: file.type,
      blob: file,
    }),
    tx.done,
  ]);
}

export async function listBooks(): Promise<Book[]> {
  const db = await getDb();
  return db.getAll('books');
}

export async function getBook(id: string): Promise<Book | undefined> {
  const db = await getDb();
  return db.get('books', id);
}

export async function getBookFile(id: string): Promise<StoredFile | undefined> {
  const db = await getDb();
  return db.get('files', id);
}

export async function deleteBook(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['books', 'files'], 'readwrite');
  await Promise.all([
    tx.objectStore('books').delete(id),
    tx.objectStore('files').delete(id),
    tx.done,
  ]);
}
