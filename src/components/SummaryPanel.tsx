import { useMemo, useState } from 'react';
import { useSettingsStore } from '../store/settingsStore';
import { getSummarizer, ABSTRACTIVE_COMING_SOON_NOTE } from '../services/summary';

interface SummaryPanelProps {
  chapterText: string;
}

// Collapsible per spec; the summary itself is computed eagerly (regardless of
// collapsed state) since extractive summarization is instant and offline —
// "generated before/at playback start", not deferred until the panel opens.
export function SummaryPanel({ chapterText }: SummaryPanelProps) {
  const [open, setOpen] = useState(false);
  const summarizerMode = useSettingsStore((s) => s.summarizerMode);
  const setSummarizerMode = useSettingsStore((s) => s.setSummarizerMode);

  const summary = useMemo(
    () => getSummarizer(summarizerMode).summarize(chapterText, 3),
    [chapterText, summarizerMode],
  );

  return (
    <div className="mb-8 rounded-lg border border-border bg-surface">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span className="font-medium text-fg">Summary</span>
        <span className="text-fg-subtle" aria-hidden="true">
          {open ? '▾' : '▸'}
        </span>
      </button>
      {open && (
        <div className="border-t border-border px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-fg-subtle">
            <span>Mode:</span>
            <button
              type="button"
              onClick={() => setSummarizerMode('extractive')}
              className={`focus-visible:outline-2 focus-visible:outline-accent ${summarizerMode === 'extractive' ? 'font-semibold text-accent' : 'hover:text-fg'}`}
            >
              Extractive
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setSummarizerMode('abstractive')}
              className={`focus-visible:outline-2 focus-visible:outline-accent ${summarizerMode === 'abstractive' ? 'font-semibold text-accent' : 'hover:text-fg'}`}
            >
              Abstractive
            </button>
          </div>

          {summarizerMode === 'abstractive' && (
            <p className="mt-2 text-xs text-fg-subtle">{ABSTRACTIVE_COMING_SOON_NOTE}</p>
          )}

          {summary.length === 0 ? (
            <p className="mt-2 text-sm text-fg-muted">Not enough text to summarize.</p>
          ) : (
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-fg">
              {summary.map((sentence, i) => (
                <li key={i}>{sentence}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
