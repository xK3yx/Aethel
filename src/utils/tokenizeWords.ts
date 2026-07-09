export interface WordToken {
  type: 'word' | 'space';
  text: string;
}

/** Splits sentence text into clickable word tokens and the whitespace between them, preserving both. */
export function tokenizeWords(text: string): WordToken[] {
  return text
    .split(/(\s+)/)
    .filter((t) => t.length > 0)
    .map((t) => ({ type: /^\s+$/.test(t) ? 'space' : 'word', text: t }));
}

/** Strips leading/trailing punctuation from a clicked word token before dictionary lookup (Phase 6). */
export function cleanWordForLookup(word: string): string {
  return word.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
}
