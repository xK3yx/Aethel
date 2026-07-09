import type { Summarizer } from './Summarizer';
import { ExtractiveSummarizer } from './ExtractiveSummarizer';
import { AbstractiveSummarizer } from './AbstractiveSummarizer';
import type { Sentence } from '../../models/Book';

export type SummarizerMode = 'extractive' | 'abstractive';

export const ABSTRACTIVE_COMING_SOON_NOTE =
  'Abstractive summarization is coming soon — showing the extractive summary for now.';

const extractive = new ExtractiveSummarizer();
const abstractive = new AbstractiveSummarizer();

export function getSummarizer(mode: SummarizerMode): Summarizer {
  return mode === 'abstractive' ? abstractive : extractive;
}

/**
 * Joins a chapter's already-segmented sentences back into the plain text a
 * Summarizer expects, guaranteeing each ends in terminal punctuation before
 * joining. Without this, a punctuation-less sentence (e.g. a bare chapter
 * heading like "The Beginning") would fuse with the next one when the
 * Summarizer re-segments the joined text, since there'd be no boundary for
 * it to find.
 */
export function sentencesToSummarizerText(sentences: Sentence[]): string {
  return sentences.map((s) => (/[.!?]$/.test(s.text) ? s.text : `${s.text}.`)).join(' ');
}
