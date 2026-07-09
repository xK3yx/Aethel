/**
 * All chapter summarization goes through this interface (AETHEL_SPEC.md
 * Appendix A) so a real abstractive backend is a single-file drop-in later —
 * see services/summary/index.ts.
 */
export interface Summarizer {
  /** Returns up to `maxSentences` summary sentences, in original reading order. */
  summarize(text: string, maxSentences?: number): string[];
}
