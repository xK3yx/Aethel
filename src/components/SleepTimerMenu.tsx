import { useEffect, useState } from 'react';
import { useSleepTimerStore } from '../store/sleepTimerStore';

const MINUTE_OPTIONS = [5, 15, 30, 45, 60];

// `resetKey` lets callers force an immediate refresh (not just on the next
// interval tick) when something the display derives from — e.g. a new
// deadline — changes, so the label doesn't show a stale minute count right
// after starting a new timer. Fixed-arity (not a spread array) so the
// useEffect dependency list is always the same length across renders.
function useNow(intervalMs: number, resetKey: unknown): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, resetKey]);
  return now;
}

export function SleepTimerMenu() {
  const { mode, deadlineAt, startMinutes, startStopAtChapterEnd, cancel } = useSleepTimerStore();
  const [open, setOpen] = useState(false);
  const now = useNow(30_000, deadlineAt);

  const label =
    mode === 'off'
      ? 'Sleep timer'
      : mode === 'chapterEnd'
        ? 'Sleep: end of chapter'
        : `Sleep: ${Math.max(0, Math.ceil(((deadlineAt ?? now) - now) / 60_000))}m left`;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`rounded-md border px-2 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-accent ${
          mode !== 'off'
            ? 'border-accent text-accent'
            : 'border-border text-fg-muted hover:text-fg'
        }`}
      >
        {label}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 mb-2 w-44 rounded-md border border-border bg-bg-elevated py-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              cancel();
              setOpen(false);
            }}
            className="block w-full px-3 py-1.5 text-left text-sm text-fg-muted hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
          >
            Off
          </button>
          {MINUTE_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              role="menuitem"
              onClick={() => {
                startMinutes(m);
                setOpen(false);
              }}
              className="block w-full px-3 py-1.5 text-left text-sm text-fg-muted hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            >
              Stop after {m} min
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              startStopAtChapterEnd();
              setOpen(false);
            }}
            className="block w-full px-3 py-1.5 text-left text-sm text-fg-muted hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
          >
            Stop at end of chapter
          </button>
        </div>
      )}
    </div>
  );
}
