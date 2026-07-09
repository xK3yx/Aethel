import { Link } from 'react-router-dom';
import type { Book } from '../models/Book';
import { coverColorsForId } from '../theme/coverPalette';

interface BookCardProps {
  book: Book;
  onDelete: (id: string) => void;
}

export function BookCard({ book, onDelete }: BookCardProps) {
  const { background, foreground } = coverColorsForId(book.id);

  return (
    <div className="group relative flex flex-col">
      <Link
        to={`/read/${book.id}`}
        className="flex aspect-[2/3] flex-col justify-between rounded-lg p-4 shadow-md transition-transform focus-visible:outline-2 focus-visible:outline-accent group-hover:scale-[1.02]"
        style={{ backgroundColor: background, color: foreground }}
      >
        <span className="font-serif text-lg font-semibold leading-snug line-clamp-5">
          {book.title}
        </span>
        {book.author && (
          <span className="text-sm opacity-80 line-clamp-2">{book.author}</span>
        )}
      </Link>
      <div className="mt-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-fg">{book.title}</p>
          {book.author && <p className="truncate text-xs text-fg-muted">{book.author}</p>}
        </div>
        <button
          type="button"
          onClick={() => onDelete(book.id)}
          aria-label={`Delete ${book.title}`}
          className="shrink-0 rounded-md px-2 py-1 text-xs text-fg-subtle opacity-0 transition-opacity hover:bg-surface hover:text-red-400 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent group-hover:opacity-100"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
