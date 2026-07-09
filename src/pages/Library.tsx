import { useEffect } from 'react';
import { useLibraryStore } from '../store/libraryStore';
import { BookCard } from '../components/BookCard';
import { UploadDropzone } from '../components/UploadDropzone';

export function Library() {
  const { books, status, error, loadBooks, removeBook } = useLibraryStore();

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold text-fg">Library</h1>

      {status === 'error' && (
        <p className="mt-4 rounded-md border border-red-900 bg-red-950 px-4 py-3 text-red-300">
          Couldn't load your library: {error}
        </p>
      )}

      {status === 'loading' && <p className="mt-4 text-fg-muted">Loading your library…</p>}

      {status === 'ready' && error && (
        <p className="mt-4 rounded-md border border-red-900 bg-red-950 px-4 py-3 text-red-300">
          {error}
        </p>
      )}

      {status === 'ready' && books.length === 0 && (
        <div className="mt-8">
          <UploadDropzone />
        </div>
      )}

      {status === 'ready' && books.length > 0 && (
        <>
          <div className="mt-6">
            <UploadDropzone compact />
          </div>
          <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {books.map((book) => (
              <BookCard key={book.id} book={book} onDelete={(id) => void removeBook(id)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
