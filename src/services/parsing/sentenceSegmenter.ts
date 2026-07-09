import type { Sentence } from '../../models/Book';

// Heuristic sentence splitter: not a full NLP model, just enough to avoid
// splitting on common abbreviations and decimals. Handles the shape of prose
// text found in books; not guaranteed correct on edge cases like nested quotes
// or unusual abbreviations.

// Common English abbreviations whose trailing "." should not be treated as a
// sentence boundary. Lowercased, without the trailing period.
const ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'mx', 'dr', 'prof', 'sr', 'jr', 'st', 'ave', 'vs',
  'etc', 'e.g', 'i.e', 'u.s', 'u.k', 'u.s.a', 'inc', 'ltd', 'co', 'corp',
  'no', 'fig', 'vol', 'pp', 'approx', 'gen', 'col', 'capt', 'lt', 'rev',
  'hon', 'esq', 'al', 'cf', 'ca',
]);

// Matches a run of sentence-ending punctuation, optionally followed by closing
// quotes/brackets, then whitespace (or end of string).
const BOUNDARY_RE = /[.!?]+(["')\]”’]*)(\s+|$)/g;

function lastWord(text: string): string {
  const match = /([a-zA-Z][a-zA-Z.]*)$/.exec(text);
  return match ? match[1].toLowerCase() : '';
}

function isAbbreviation(precedingText: string): boolean {
  const word = lastWord(precedingText).replace(/\.$/, '');
  if (ABBREVIATIONS.has(word)) return true;
  // Single letter followed by "." is almost always an initial (e.g. "J. K. Rowling").
  if (/^[a-zA-Z]$/.test(word)) return true;
  return false;
}

/**
 * Splits paragraph text into sentences, assigning book-global char offsets.
 * `startOffset` is the global offset of `text[0]`.
 * Returns the sentences plus the global offset just past the paragraph's last
 * character, so callers can compute the next paragraph's start offset.
 */
export function segmentParagraph(
  text: string,
  startOffset: number,
): { sentences: Sentence[]; endOffset: number } {
  const sentences: Sentence[] = [];
  const globalEnd = startOffset + text.length;

  if (!text.trim()) {
    return { sentences, endOffset: globalEnd };
  }

  let segmentStart = 0;
  BOUNDARY_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = BOUNDARY_RE.exec(text)) !== null) {
    const boundaryEnd = match.index + match[0].length;
    const punctuationStart = match.index;
    const isPeriodBoundary = text[punctuationStart] === '.';
    const precedingText = text.slice(segmentStart, punctuationStart);
    const followingChar = text.slice(boundaryEnd).trimStart()[0];

    const looksLikeAbbreviation = isPeriodBoundary && isAbbreviation(precedingText);
    // A lowercase (or digit) char right after likely means this wasn't really
    // the end of a sentence (decimal number, abbreviation mid-sentence, etc.).
    const followedByLowercase = followingChar !== undefined && /[a-z0-9]/.test(followingChar);

    if (looksLikeAbbreviation || followedByLowercase) {
      continue;
    }

    pushSentence(sentences, text, segmentStart, boundaryEnd, startOffset);
    segmentStart = boundaryEnd;
  }

  // Trailing text with no terminal punctuation (last sentence in paragraph/chapter).
  if (segmentStart < text.length) {
    pushSentence(sentences, text, segmentStart, text.length, startOffset);
  }

  return { sentences, endOffset: globalEnd };
}

function pushSentence(
  sentences: Sentence[],
  text: string,
  rawStart: number,
  rawEnd: number,
  globalOffsetBase: number,
): void {
  const raw = text.slice(rawStart, rawEnd);
  const leadingWs = raw.length - raw.trimStart().length;
  const trimmed = raw.trim();
  if (!trimmed) return;

  const start = rawStart + leadingWs;
  const end = start + trimmed.length;
  sentences.push({
    text: trimmed,
    startOffset: globalOffsetBase + start,
    endOffset: globalOffsetBase + end,
  });
}
