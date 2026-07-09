import type { Sentence } from '../models/Book';

// Web Speech has no seek-to-timestamp or duration API — there is no ground
// truth to display. This is a rough word-count-based estimate purely for a
// "~mm:ss" label alongside the sentence-based scrubber; it should never be
// presented as exact. 150 wpm is a commonly-cited average narration pace at
// the default (1.0) rate.
const BASE_WORDS_PER_MINUTE = 150;

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Estimated seconds to speak sentences[0..indexInclusive] at the given rate. */
export function estimateSecondsUpTo(
  sentences: Sentence[],
  indexInclusive: number,
  rate: number,
): number {
  let words = 0;
  for (let i = 0; i <= indexInclusive && i < sentences.length; i++) {
    words += wordCount(sentences[i].text);
  }
  const wordsPerMinute = BASE_WORDS_PER_MINUTE * rate;
  return wordsPerMinute > 0 ? (words / wordsPerMinute) * 60 : 0;
}

export function formatEstimatedDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(s / 60);
  const seconds = s % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
