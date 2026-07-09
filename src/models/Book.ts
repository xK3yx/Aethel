// Book-global character offsets: every Sentence's start/endOffset is a position
// in the notional concatenation of the whole book's text (paragraphs joined by
// "\n\n", sentences within a paragraph joined by a single space — see
// services/parsing/sentenceSegmenter.ts for the exact cursor arithmetic). This
// lets a single integer (ReadingPosition.charOffset) locate an exact sentence
// via binary search, independent of chapter/paragraph indices, which is what
// enables highlighting + cross-device resume in later phases.

export interface Sentence {
  text: string;
  /** Book-global char offset, inclusive. */
  startOffset: number;
  /** Book-global char offset, exclusive. */
  endOffset: number;
}

export interface Paragraph {
  sentences: Sentence[];
}

export interface Chapter {
  title: string;
  paragraphs: Paragraph[];
}

export interface Book {
  id: string;
  title: string;
  author?: string;
  /** Best-effort ISO 639-3 code from language detection; undefined if undetermined. */
  language?: string;
  chapters: Chapter[];
}
