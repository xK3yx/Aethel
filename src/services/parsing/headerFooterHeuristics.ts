// Heuristic-only. Given raw per-page line arrays (before paragraph grouping),
// drops lines that are almost certainly running headers/footers/page numbers,
// not real book content. Two independent heuristics, either one is enough to
// drop a line:
//
//   (a) The line's normalized form appears on more than 60% of pages. We
//       normalize by lowercasing, collapsing whitespace, and replacing digit
//       runs with "#" — this catches headers like "Chapter 3 — Aethel" that
//       repeat every page but change a chapter number, not just exact repeats.
//   (b) The line matches a page-number-only pattern (plain digits, "Page N",
//       or a lone roman numeral) regardless of repetition.
//
// False positives are possible (e.g. a genuinely short repeated line of prose,
// or a one-word chapter body line that happens to be a roman numeral like "I").
// Acceptable tradeoff for a heuristic; not attempting OCR-grade layout analysis.

export interface PageLines {
  pageIndex: number;
  lines: string[];
}

const PAGE_NUMBER_PATTERNS = [
  /^\s*\d+\s*$/,
  /^\s*page\s+\d+\s*$/i,
  /^\s*[ivxlcdm]+\s*$/i,
];

const REPEAT_THRESHOLD_RATIO = 0.6;

export function normalizeLine(line: string): string {
  return line.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\d+/g, '#');
}

export function isPageNumberLine(line: string): boolean {
  return PAGE_NUMBER_PATTERNS.some((re) => re.test(line));
}

/** Normalized forms of lines that repeat on more than 60% of pages. */
export function computeRepeatingNormalizedLines(pages: PageLines[]): Set<string> {
  const totalPages = pages.length;
  if (totalPages === 0) return new Set();

  const pageCountByNormalized = new Map<string, number>();
  for (const page of pages) {
    const seenOnThisPage = new Set<string>();
    for (const line of page.lines) {
      const norm = normalizeLine(line);
      if (!norm || seenOnThisPage.has(norm)) continue;
      seenOnThisPage.add(norm);
      pageCountByNormalized.set(norm, (pageCountByNormalized.get(norm) ?? 0) + 1);
    }
  }

  const threshold = totalPages * REPEAT_THRESHOLD_RATIO;
  return new Set(
    [...pageCountByNormalized.entries()]
      .filter(([, count]) => count > threshold)
      .map(([norm]) => norm),
  );
}

export function isHeaderFooterLine(line: string, repeatingNormalizedLines: Set<string>): boolean {
  const norm = normalizeLine(line);
  if (norm && repeatingNormalizedLines.has(norm)) return true;
  return isPageNumberLine(line);
}

export function stripHeadersFooters(pages: PageLines[]): PageLines[] {
  const repeatingNormalizedLines = computeRepeatingNormalizedLines(pages);
  return pages.map((page) => ({
    pageIndex: page.pageIndex,
    lines: page.lines.filter((line) => !isHeaderFooterLine(line, repeatingNormalizedLines)),
  }));
}
