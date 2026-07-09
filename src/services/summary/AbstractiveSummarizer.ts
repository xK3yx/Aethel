import type { Summarizer } from './Summarizer';
import { ExtractiveSummarizer } from './ExtractiveSummarizer';

// AETHEL_SPEC.md: never required, never bills by default. A real abstractive
// backend (a free-tier LLM called only with a user-supplied key) is a future
// single-file drop-in behind the same Summarizer interface — not built here,
// since it would need key-management UI and is explicitly optional. For v1
// this just delegates to the extractive summarizer; the UI is responsible for
// showing the "abstractive mode coming soon" note (see
// services/summary/index.ts's ABSTRACTIVE_COMING_SOON_NOTE) rather than this
// class injecting prose into what should be a plain array of summary
// sentences.
export class AbstractiveSummarizer implements Summarizer {
  private fallback = new ExtractiveSummarizer();

  summarize(text: string, maxSentences = 3): string[] {
    return this.fallback.summarize(text, maxSentences);
  }
}
