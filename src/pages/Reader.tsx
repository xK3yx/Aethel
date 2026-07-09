import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as BookStore from '../services/storage/BookStore';
import { loadPosition, savePosition } from '../services/storage/PositionSync';
import { toBcp47Prefix } from '../services/parsing/languageDetect';
import { findSentenceIndexForOffset } from '../utils/readingPosition';
import { usePlayerStore } from '../store/playerStore';
import { tokenizeWords } from '../utils/tokenizeWords';
import { VocabPopover } from '../components/VocabPopover';
import { SummaryPanel } from '../components/SummaryPanel';
import { sentencesToSummarizerText } from '../services/summary';

type LoadState = 'loading' | 'ready' | 'not-found' | 'error';

interface VocabSelection {
  word: string;
  position: { x: number; y: number };
}

export function Reader() {
  const { bookId } = useParams<{ bookId: string }>();
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [vocab, setVocab] = useState<VocabSelection | null>(null);
  const activeSentenceRef = useRef<HTMLSpanElement | null>(null);

  const playerBookId = usePlayerStore((s) => s.bookId);
  const bookTitle = usePlayerStore((s) => s.bookTitle);
  const chapters = usePlayerStore((s) => s.chapters);
  const chapterIndex = usePlayerStore((s) => s.chapterIndex);
  const sentenceIndex = usePlayerStore((s) => s.sentenceIndex);
  const sentences = usePlayerStore((s) => s.sentences);
  const isPaused = usePlayerStore((s) => s.isPaused);
  const loadBook = usePlayerStore((s) => s.loadBook);
  const goToChapter = usePlayerStore((s) => s.goToChapter);

  useEffect(() => {
    if (!bookId) return;
    if (playerBookId === bookId) {
      // Already loaded in the (persistent) player — e.g. navigated back while
      // playing. Don't reset playback position by reloading.
      setLoadState('ready');
      return;
    }
    let cancelled = false;
    setLoadState('loading');
    (async () => {
      try {
        const [book, position] = await Promise.all([
          BookStore.getBook(bookId),
          loadPosition(bookId),
        ]);
        if (cancelled) return;
        if (!book) {
          setLoadState('not-found');
          return;
        }
        const resumeChapterIndex = position
          ? Math.min(position.chapterIndex, book.chapters.length - 1)
          : 0;
        const resumeChapter = book.chapters[resumeChapterIndex];
        const startSentenceIndex =
          position && resumeChapter
            ? findSentenceIndexForOffset(resumeChapter, position.charOffset)
            : undefined;
        loadBook({
          bookId: book.id,
          bookTitle: book.title,
          chapters: book.chapters,
          preferredLang: toBcp47Prefix(book.language),
          startChapterIndex: resumeChapterIndex,
          startSentenceIndex,
        });
        setLoadState('ready');
      } catch (e) {
        if (cancelled) return;
        setErrorMessage(e instanceof Error ? e.message : String(e));
        setLoadState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bookId, playerBookId, loadBook]);

  useEffect(() => {
    if (sentenceIndex < 0) return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    activeSentenceRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [sentenceIndex]);

  // Persist position on pause and on chapter change (AETHEL_SPEC.md Phase 7)
  // — offline-first: PositionSync.savePosition writes locally immediately and
  // only best-effort pushes to Supabase, so this never blocks on network.
  useEffect(() => {
    if (!bookId || !isPaused) return;
    const sentence = sentences[Math.max(sentenceIndex, 0)];
    if (!sentence) return;
    void savePosition({
      bookId,
      chapterIndex,
      charOffset: sentence.startOffset,
      updatedAt: new Date().toISOString(),
    });
  }, [bookId, chapterIndex, sentenceIndex, isPaused, sentences]);

  // Also save on navigation away (component unmount) — reads live values via
  // a ref so the cleanup isn't stuck with whatever they were when the effect
  // was first set up.
  const latestRef = useRef({ bookId, chapterIndex, sentenceIndex, sentences });
  latestRef.current = { bookId, chapterIndex, sentenceIndex, sentences };
  useEffect(() => {
    return () => {
      const latest = latestRef.current;
      if (!latest.bookId) return;
      const sentence = latest.sentences[Math.max(latest.sentenceIndex, 0)];
      if (!sentence) return;
      void savePosition({
        bookId: latest.bookId,
        chapterIndex: latest.chapterIndex,
        charOffset: sentence.startOffset,
        updatedAt: new Date().toISOString(),
      });
    };
  }, []);

  if (loadState === 'loading') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-fg-muted">Loading book…</p>
      </div>
    );
  }

  if (loadState === 'not-found') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-fg">This book couldn't be found in your library.</p>
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="rounded-md border border-red-900 bg-red-950 px-4 py-3 text-red-300">
          Couldn't load this book: {errorMessage}
        </p>
      </div>
    );
  }

  const chapter = chapters[chapterIndex];

  if (!chapter) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-fg">This book has no readable chapters.</p>
      </div>
    );
  }

  const handleWordClick = (e: React.MouseEvent, word: string) => {
    setVocab({ word, position: { x: e.clientX, y: e.clientY } });
  };

  // Keyboard equivalent of the click handler above — there's no pointer
  // position for a keyboard activation, so position the popover from the
  // word's own bounding box instead.
  const handleWordKeyDown = (e: React.KeyboardEvent<HTMLSpanElement>, word: string) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setVocab({ word, position: { x: rect.left + rect.width / 2, y: rect.bottom } });
  };

  let runningSentenceIndex = -1;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <nav className="flex items-center justify-between text-sm text-fg-muted">
        <button
          type="button"
          onClick={() => goToChapter(chapterIndex - 1)}
          disabled={chapterIndex === 0}
          className="rounded-md px-2 py-1 hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-30 disabled:hover:bg-transparent"
        >
          ‹ Previous chapter
        </button>
        <span className="truncate px-2 text-fg-subtle">{bookTitle}</span>
        <button
          type="button"
          onClick={() => goToChapter(chapterIndex + 1)}
          disabled={chapterIndex >= chapters.length - 1}
          className="rounded-md px-2 py-1 hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-30 disabled:hover:bg-transparent"
        >
          Next chapter ›
        </button>
      </nav>

      <h1 className="mt-4 font-serif text-3xl font-semibold text-fg">{chapter.title}</h1>

      <div className="mt-6">
        <SummaryPanel
          chapterText={sentencesToSummarizerText(chapter.paragraphs.flatMap((p) => p.sentences))}
        />
      </div>

      <article className="space-y-6 font-serif text-lg leading-relaxed text-fg">
        {chapter.paragraphs.map((paragraph, pIdx) => (
          <p key={pIdx}>
            {paragraph.sentences.map((sentence, sIdx) => {
              runningSentenceIndex += 1;
              const thisIndex = runningSentenceIndex;
              const isActive = thisIndex === sentenceIndex;
              return (
                <span
                  key={sIdx}
                  ref={isActive ? activeSentenceRef : undefined}
                  className={isActive ? 'rounded bg-accent/25 text-fg' : undefined}
                >
                  {tokenizeWords(sentence.text).map((token, tIdx) =>
                    token.type === 'word' ? (
                      <span
                        key={tIdx}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => handleWordClick(e, token.text)}
                        onKeyDown={(e) => handleWordKeyDown(e, token.text)}
                        className="cursor-pointer rounded hover:bg-surface-hover hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        {token.text}
                      </span>
                    ) : (
                      token.text
                    ),
                  )}{' '}
                </span>
              );
            })}
          </p>
        ))}
      </article>

      {vocab && (
        <VocabPopover word={vocab.word} position={vocab.position} onClose={() => setVocab(null)} />
      )}
    </div>
  );
}
