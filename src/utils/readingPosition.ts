import type { Chapter } from '../models/Book';

/** Finds the sentence index in `chapter` containing (or nearest past) `charOffset`. */
export function findSentenceIndexForOffset(chapter: Chapter, charOffset: number): number {
  const sentences = chapter.paragraphs.flatMap((p) => p.sentences);
  for (let i = 0; i < sentences.length; i++) {
    if (charOffset < sentences[i].endOffset) return i;
  }
  return Math.max(sentences.length - 1, 0);
}
