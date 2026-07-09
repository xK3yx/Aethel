import { useRef, useState } from 'react';
import { useLibraryStore } from '../store/libraryStore';

interface UploadItem {
  id: string;
  fileName: string;
  status: 'reading' | 'parsing' | 'saving' | 'done' | 'error';
  error?: string;
}

const ACCEPTED_EXTENSIONS = ['.pdf', '.epub'];

function stripExtension(fileName: string): string {
  return fileName.replace(/\.(pdf|epub)$/i, '');
}

interface UploadDropzoneProps {
  /** Compact variant for when the library already has books; full-width prominent variant otherwise. */
  compact?: boolean;
}

export function UploadDropzone({ compact = false }: UploadDropzoneProps) {
  const addBook = useLibraryStore((s) => s.addBook);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const updateItem = (id: string, patch: Partial<UploadItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const processFile = async (file: File) => {
    const id = crypto.randomUUID();
    const lowerName = file.name.toLowerCase();
    const isEpub = lowerName.endsWith('.epub');
    const isPdf = lowerName.endsWith('.pdf');

    setItems((prev) => [...prev, { id, fileName: file.name, status: 'reading' }]);

    if (!isEpub && !isPdf) {
      updateItem(id, { status: 'error', error: 'Unsupported file type — only PDF and EPUB are supported.' });
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      updateItem(id, { status: 'parsing' });

      const bookId = crypto.randomUUID();
      const fileNameHint = stripExtension(file.name);
      // Dynamically imported: pdfjs-dist/epubjs are heavy and otherwise-unused
      // until someone actually uploads a file — keeps them out of the initial
      // bundle for the common case (opening the library, reading a book).
      const book = isEpub
        ? await (await import('../services/parsing/EpubParser')).parseEpub(buffer, {
            id: bookId,
            fileNameHint,
          })
        : await (await import('../services/parsing/PdfParser')).parsePdf(buffer, {
            id: bookId,
            fileNameHint,
          });

      if (book.chapters.length === 0) {
        throw new Error('No readable text found in this file.');
      }

      updateItem(id, { status: 'saving' });
      await addBook(book, file);
      updateItem(id, { status: 'done' });

      // Clear the "done" toast after a moment; keep failures visible until dismissed.
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 2500);
    } catch (e) {
      updateItem(id, {
        status: 'error',
        error: e instanceof Error ? e.message : 'Could not read this file — it may be corrupted.',
      });
    }
  };

  const processFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    Array.from(fileList).forEach((file) => void processFile(file));
  };

  const dismissItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragActive(true);
        }}
        onDragLeave={() => setIsDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragActive(false);
          processFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        className={`cursor-pointer rounded-xl border-2 border-dashed text-center transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
          isDragActive ? 'border-accent bg-surface-hover' : 'border-border bg-surface hover:bg-surface-hover'
        } ${compact ? 'px-4 py-4' : 'px-8 py-16'}`}
      >
        <p className={`font-medium text-fg ${compact ? 'text-sm' : 'text-lg'}`}>
          {compact ? 'Drop a PDF or EPUB, or click to browse' : 'Drag a PDF or EPUB here'}
        </p>
        {!compact && <p className="mt-1 text-sm text-fg-muted">or click to browse your files</p>}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS.join(',')}
          multiple
          className="hidden"
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                item.status === 'error'
                  ? 'border-red-900 bg-red-950 text-red-300'
                  : 'border-border bg-surface text-fg-muted'
              }`}
            >
              <span className="truncate">
                {item.fileName}
                {item.status !== 'error' && ` — ${item.status}…`}
                {item.status === 'error' && `: ${item.error}`}
              </span>
              {item.status === 'error' && (
                <button
                  type="button"
                  onClick={() => dismissItem(item.id)}
                  className="ml-3 shrink-0 text-red-300 hover:text-red-200 focus-visible:outline-2 focus-visible:outline-accent"
                  aria-label={`Dismiss error for ${item.fileName}`}
                >
                  Dismiss
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
