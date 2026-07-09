import { useState } from 'react';
import type { Book } from '../models/Book';
import { parsePdf } from '../services/parsing/PdfParser';
import { parseEpub } from '../services/parsing/EpubParser';

// Dev-only harness for Phase 2 verification (AETHEL_SPEC.md Checkpoint 2).
// Registered in App.tsx only when import.meta.env.DEV — never shipped in a
// production build.

interface ParseStats {
  format: string;
  title: string;
  author?: string;
  language?: string;
  chapterCount: number;
  paragraphCount: number;
  sentenceCount: number;
  offsetsMonotonic: boolean;
  firstSentence?: string;
  lastSentence?: string;
  book: Book;
}

function analyze(format: string, book: Book): ParseStats {
  let paragraphCount = 0;
  let sentenceCount = 0;
  let offsetsMonotonic = true;
  let prevEnd = -1;
  let firstSentence: string | undefined;
  let lastSentence: string | undefined;

  for (const chapter of book.chapters) {
    for (const paragraph of chapter.paragraphs) {
      paragraphCount++;
      for (const sentence of paragraph.sentences) {
        sentenceCount++;
        if (sentence.startOffset < prevEnd || sentence.endOffset < sentence.startOffset) {
          offsetsMonotonic = false;
        }
        prevEnd = sentence.endOffset;
        if (!firstSentence) firstSentence = sentence.text;
        lastSentence = sentence.text;
      }
    }
  }

  return {
    format,
    title: book.title,
    author: book.author,
    language: book.language,
    chapterCount: book.chapters.length,
    paragraphCount,
    sentenceCount,
    offsetsMonotonic,
    firstSentence,
    lastSentence,
    book,
  };
}

async function fetchArrayBuffer(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.arrayBuffer();
}

export function DevParseTest() {
  const [results, setResults] = useState<ParseStats[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const runBundledFixtures = async () => {
    setRunning(true);
    setError(null);
    setResults([]);
    try {
      const [pdfBuffer, epubBuffer] = await Promise.all([
        fetchArrayBuffer('/dev-fixtures/sample.pdf'),
        fetchArrayBuffer('/dev-fixtures/sample.epub'),
      ]);
      const pdfBook = await parsePdf(pdfBuffer, { id: 'dev-sample-pdf', fileNameHint: 'sample.pdf' });
      const epubBook = await parseEpub(epubBuffer, {
        id: 'dev-sample-epub',
        fileNameHint: 'sample.epub',
      });
      setResults([analyze('PDF', pdfBook), analyze('EPUB', epubBook)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  const runUploadedFile = async (file: File) => {
    setRunning(true);
    setError(null);
    try {
      const buffer = await file.arrayBuffer();
      const isEpub = file.name.toLowerCase().endsWith('.epub');
      const book = isEpub
        ? await parseEpub(buffer, { id: `dev-upload-${file.name}`, fileNameHint: file.name })
        : await parsePdf(buffer, { id: `dev-upload-${file.name}`, fileNameHint: file.name });
      setResults((prev) => [...prev, analyze(isEpub ? 'EPUB (uploaded)' : 'PDF (uploaded)', book)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold text-fg">Dev: Parse Test Harness</h1>
      <p className="mt-2 text-fg-muted">
        Parses the bundled sample fixtures (public/dev-fixtures/) or a file you upload, and
        reports chapter/paragraph/sentence counts plus an offset-monotonicity check.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={runBundledFixtures}
          disabled={running}
          className="rounded-md bg-accent px-4 py-2 font-medium text-accent-fg disabled:opacity-50"
        >
          {running ? 'Parsing…' : 'Parse bundled samples'}
        </button>
        <label className="rounded-md border border-border px-4 py-2 font-medium text-fg-muted hover:text-fg">
          Upload a file…
          <input
            type="file"
            accept=".pdf,.epub"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void runUploadedFile(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {error && (
        <p className="mt-6 rounded-md border border-red-900 bg-red-950 px-4 py-3 text-red-300">
          {error}
        </p>
      )}

      {results.map((r, i) => (
        <div key={i} className="mt-6 rounded-lg border border-border bg-surface p-4">
          <h2 className="font-serif text-xl font-semibold text-fg">
            {r.format}: {r.title}
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
            <dt className="text-fg-subtle">Author</dt>
            <dd className="col-span-2 text-fg sm:col-span-1">{r.author ?? '—'}</dd>
            <dt className="text-fg-subtle">Language</dt>
            <dd className="col-span-2 text-fg sm:col-span-1">{r.language ?? 'undetermined'}</dd>
            <dt className="text-fg-subtle">Chapters</dt>
            <dd className="col-span-2 text-fg sm:col-span-1">{r.chapterCount}</dd>
            <dt className="text-fg-subtle">Paragraphs</dt>
            <dd className="col-span-2 text-fg sm:col-span-1">{r.paragraphCount}</dd>
            <dt className="text-fg-subtle">Sentences</dt>
            <dd className="col-span-2 text-fg sm:col-span-1">{r.sentenceCount}</dd>
            <dt className="text-fg-subtle">Offsets monotonic</dt>
            <dd className={`col-span-2 sm:col-span-1 ${r.offsetsMonotonic ? 'text-green-400' : 'text-red-400'}`}>
              {r.offsetsMonotonic ? 'yes' : 'NO — bug'}
            </dd>
          </dl>
          <p className="mt-3 text-sm text-fg-muted">
            <span className="text-fg-subtle">Chapter titles:</span>{' '}
            {r.book.chapters.map((c) => c.title).join(' / ')}
          </p>
          <p className="mt-2 text-sm text-fg-muted">
            <span className="text-fg-subtle">First sentence:</span> {r.firstSentence}
          </p>
          <p className="mt-1 text-sm text-fg-muted">
            <span className="text-fg-subtle">Last sentence:</span> {r.lastSentence}
          </p>
        </div>
      ))}
    </div>
  );
}
