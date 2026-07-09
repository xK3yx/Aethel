import { useEffect, useRef, useState } from 'react';
import { cleanWordForLookup } from '../utils/tokenizeWords';
import { lookupWord, type DictionaryEntry } from '../services/dictionary/Dictionary';

interface VocabPopoverProps {
  word: string;
  /** Viewport coordinates of the click, used to position the popover near the word. */
  position: { x: number; y: number };
  onClose: () => void;
}

const POPOVER_WIDTH = 300;

type LookupState =
  | { status: 'loading' }
  | { status: 'found'; entry: DictionaryEntry }
  | { status: 'not-found' }
  | { status: 'error'; message: string };

export function VocabPopover({ word, position, onClose }: VocabPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cleanedWord = cleanWordForLookup(word);
  const [state, setState] = useState<LookupState>({ status: 'loading' });
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (!cleanedWord) {
      setState({ status: 'not-found' });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    lookupWord(cleanedWord)
      .then((entry) => {
        if (cancelled) return;
        setState(entry ? { status: 'found', entry } : { status: 'not-found' });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setState({
          status: 'error',
          message: e instanceof Error ? e.message : 'Lookup failed.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [cleanedWord, retryToken]);

  const left = Math.min(Math.max(position.x - POPOVER_WIDTH / 2, 8), window.innerWidth - POPOVER_WIDTH - 8);
  const top = position.y + 16;

  const playAudio = (url: string) => {
    new Audio(url).play().catch(() => {
      // Autoplay/network hiccups aren't worth surfacing as an error state here.
    });
  };

  const audioUrl = state.status === 'found' ? state.entry.phonetics.find((p) => p.audio)?.audio : undefined;
  const phoneticText = state.status === 'found' ? state.entry.phonetics.find((p) => p.text)?.text : undefined;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Definition for ${cleanedWord}`}
      style={{ left, top, width: POPOVER_WIDTH }}
      className="fixed z-50 max-h-96 overflow-y-auto rounded-lg border border-border bg-bg-elevated p-4 shadow-lg"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-serif text-lg font-semibold text-fg">{cleanedWord}</span>
          {phoneticText && <span className="text-sm text-fg-subtle">{phoneticText}</span>}
          {audioUrl && (
            <button
              type="button"
              onClick={() => playAudio(audioUrl)}
              aria-label={`Play pronunciation of ${cleanedWord}`}
              className="rounded p-1 text-fg-muted hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
            >
              🔊
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close definition"
          className="shrink-0 rounded px-1 text-fg-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          ✕
        </button>
      </div>

      {state.status === 'loading' && <p className="mt-2 text-sm text-fg-muted">Looking up…</p>}

      {state.status === 'not-found' && (
        <p className="mt-2 text-sm text-fg-muted">No definition found for "{cleanedWord}".</p>
      )}

      {state.status === 'error' && (
        <div className="mt-2">
          <p className="text-sm text-red-300">{state.message}</p>
          <button
            type="button"
            onClick={() => setRetryToken((t) => t + 1)}
            className="mt-1 text-sm text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
          >
            Retry
          </button>
        </div>
      )}

      {state.status === 'found' && (
        <dl className="mt-2 space-y-2">
          {state.entry.meanings.map((meaning, i) => (
            <div key={i}>
              <dt className="text-xs font-medium uppercase tracking-wide text-fg-subtle">
                {meaning.partOfSpeech}
              </dt>
              <dd>
                <ol className="mt-0.5 list-decimal space-y-1 pl-4 text-sm text-fg">
                  {meaning.definitions.map((def, j) => (
                    <li key={j}>
                      {def.definition}
                      {def.example && (
                        <span className="block text-fg-subtle italic">"{def.example}"</span>
                      )}
                    </li>
                  ))}
                </ol>
              </dd>
            </div>
          ))}
          {state.entry.meanings.length === 0 && (
            <p className="text-sm text-fg-muted">No definitions available.</p>
          )}
        </dl>
      )}
    </div>
  );
}
