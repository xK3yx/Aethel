import { create } from 'zustand';
import type { Book } from '../models/Book';
import * as BookStore from '../services/storage/BookStore';

interface LibraryState {
  books: Book[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  loadBooks: () => Promise<void>;
  addBook: (book: Book, file: File) => Promise<void>;
  removeBook: (id: string) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>()((set, get) => ({
  books: [],
  status: 'idle',
  error: null,

  loadBooks: async () => {
    set({ status: 'loading', error: null });
    try {
      const books = await BookStore.listBooks();
      set({ books, status: 'ready' });
    } catch (e) {
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  },

  addBook: async (book, file) => {
    await BookStore.addBook(book, file);
    set({ books: [...get().books, book] });
  },

  removeBook: async (id) => {
    try {
      await BookStore.deleteBook(id);
      set({ books: get().books.filter((b) => b.id !== id) });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Could not delete this book.' });
    }
  },
}));
