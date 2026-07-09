import { useEffect, useState } from 'react';
import type { Book } from '../models/Book';
import { parseEpub } from '../services/parsing/EpubParser';
import { toBcp47Prefix } from '../services/parsing/languageDetect';
import { usePlayerStore } from '../store/playerStore';

// Dev-only harness for Phase 4 verification (AETHEL_SPEC.md Checkpoint 4).
// Registered in App.tsx only when import.meta.env.DEV.

interface LogEntry {
  t: number; // ms since harness loaded
  message: string;
}

export function DevTtsTest() {
  const [book, setBook] = useState<Book | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [startedAt] = useState(() => performance.now());

  const {
    sentences,
    sentenceIndex,
    isPlaying,
    isPaused,
    rate,
    pitch,
    voiceURI,
    voices,
    error,
    loadBook,
    play,
    pause,
    resume,
    stop,
    skip,
    setRate,
    setPitch,
    setVoice,
  } = usePlayerStore();

  const addLog = (message: string) => {
    setLog((prev) => [...prev, { t: Math.round(performance.now() - startedAt), message }].slice(-100));
  };

  useEffect(() => {
    (async () => {
      const res = await fetch('/dev-fixtures/sample.epub');
      const buf = await res.arrayBuffer();
      const parsed = await parseEpub(buf, { id: 'dev-tts-sample', fileNameHint: 'sample.epub' });
      setBook(parsed);
      addLog(`Loaded sample.epub: ${parsed.chapters.length} chapters, language=${parsed.language}`);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (sentenceIndex >= 0 && sentences[sentenceIndex]) {
      addLog(
        `▶ sentence ${sentenceIndex}/${sentences.length - 1} (rate=${rate.toFixed(2)} pitch=${pitch.toFixed(2)} voice=${voiceURI ?? 'auto'}): "${sentences[sentenceIndex].text.slice(0, 60)}${sentences[sentenceIndex].text.length > 60 ? '…' : ''}"`,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentenceIndex]);

  useEffect(() => {
    if (error) addLog(`✖ error: ${error}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const loadNormalChapter = (chapterIndex: number) => {
    if (!book) return;
    loadBook({
      bookId: book.id,
      bookTitle: book.title,
      chapters: book.chapters,
      preferredLang: toBcp47Prefix(book.language),
      startChapterIndex: chapterIndex,
    });
    const count = book.chapters[chapterIndex].paragraphs.flatMap((p) => p.sentences).length;
    addLog(`Loaded chapter ${chapterIndex} ("${book.chapters[chapterIndex].title}"): ${count} sentences`);
  };

  const loadStressTestChapter = () => {
    if (!book) return;
    // Concatenates every sentence in the whole book into one synthetic
    // "chapter" — well past 15s of total speech even though no single
    // sentence/utterance is, to prove the per-sentence-utterance design
    // survives past Chrome's known ~15s single-utterance cutoff.
    const allParagraphs = book.chapters.flatMap((c) => c.paragraphs);
    loadBook({
      bookId: book.id,
      bookTitle: book.title,
      chapters: [{ title: 'Stress test (all chapters concatenated)', paragraphs: allParagraphs }],
      preferredLang: toBcp47Prefix(book.language),
    });
    const count = allParagraphs.flatMap((p) => p.sentences).length;
    addLog(`Loaded STRESS TEST chapter: ${count} sentences (all chapters concatenated)`);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold text-fg">Dev: TTS Test Harness</h1>
      <p className="mt-2 text-fg-muted">
        Exercises WebSpeechTTSProvider directly through playerStore. Watch the event log below —
        each sentence should fire in order with no gaps, including across a chapter long enough to
        exceed Chrome's ~15s single-utterance cutoff.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {book?.chapters.map((c, i) => (
          <button
            key={i}
            type="button"
            onClick={() => loadNormalChapter(i)}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-fg hover:bg-surface-hover"
          >
            Load "{c.title}" ({c.paragraphs.flatMap((p) => p.sentences).length} sentences)
          </button>
        ))}
        <button
          type="button"
          onClick={loadStressTestChapter}
          className="rounded-md border border-accent bg-surface px-3 py-1.5 text-sm text-accent hover:bg-surface-hover"
        >
          Load stress-test chapter (all sentences)
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => play()}
          disabled={sentences.length === 0}
          className="rounded-md bg-accent px-4 py-2 font-medium text-accent-fg disabled:opacity-50"
        >
          Play
        </button>
        <button
          type="button"
          onClick={pause}
          disabled={!isPlaying || isPaused}
          className="rounded-md border border-border px-4 py-2 text-fg disabled:opacity-50"
        >
          Pause
        </button>
        <button
          type="button"
          onClick={resume}
          disabled={!isPaused}
          className="rounded-md border border-border px-4 py-2 text-fg disabled:opacity-50"
        >
          Resume
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={!isPlaying && !isPaused}
          className="rounded-md border border-border px-4 py-2 text-fg disabled:opacity-50"
        >
          Stop
        </button>
        <button
          type="button"
          onClick={() => skip(-1)}
          className="rounded-md border border-border px-3 py-2 text-fg"
        >
          ⏮ Skip back
        </button>
        <button
          type="button"
          onClick={() => skip(1)}
          className="rounded-md border border-border px-3 py-2 text-fg"
        >
          Skip fwd ⏭
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-fg-muted">
        <label className="flex items-center gap-2">
          Rate
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
          />
          {rate.toFixed(1)}
        </label>
        <label className="flex items-center gap-2">
          Pitch
          <input
            type="range"
            min="0"
            max="2"
            step="0.1"
            value={pitch}
            onChange={(e) => setPitch(Number(e.target.value))}
          />
          {pitch.toFixed(1)}
        </label>
        <label className="flex items-center gap-2">
          Voice
          <select
            value={voiceURI ?? ''}
            onChange={(e) => setVoice(e.target.value || undefined)}
            className="rounded border border-border bg-surface px-2 py-1 text-fg"
          >
            <option value="">Auto</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="mt-4 text-sm text-fg">
        State: {isPlaying ? (isPaused ? 'paused' : 'playing') : 'stopped'} — sentence{' '}
        {sentenceIndex + 1}/{sentences.length}
      </p>
      {voices.length === 0 && (
        <p className="mt-1 text-sm text-amber-400">
          No voices loaded yet (async voice load in progress or unsupported browser).
        </p>
      )}

      <div className="mt-6 max-h-96 overflow-y-auto rounded-md border border-border bg-surface p-3 font-mono text-xs text-fg-muted">
        {log.length === 0 && <p>No events yet.</p>}
        {log.map((entry, i) => (
          <p key={i}>
            [{entry.t}ms] {entry.message}
          </p>
        ))}
      </div>
    </div>
  );
}
