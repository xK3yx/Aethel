import * as pdfjsLib from 'pdfjs-dist';
// Vite pattern for wiring the pdf.js worker: import its URL directly so Vite
// fingerprints/serves it correctly in both dev and production builds, instead
// of guessing a CDN or public/ path.
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import type { Book, Chapter, Paragraph } from '../../models/Book';
import {
  computeRepeatingNormalizedLines,
  isHeaderFooterLine,
  type PageLines,
} from './headerFooterHeuristics';
import { segmentParagraph } from './sentenceSegmenter';
import { detectLanguage } from './languageDetect';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// --- Chapter-detection heuristics ------------------------------------------
// PDFs carry no reliable structural chapter markers. We try to infer chapter
// breaks from font-size jumps (a heading is usually rendered noticeably larger
// than surrounding body text). If nothing in the whole document looks like a
// heading by that measure, we fall back to fixed-size page groups instead —
// simpler than trying to force a heuristic that clearly isn't finding anything.
const HEADING_FONT_RATIO = 1.25;
const HEADING_MAX_CHARS = 90;
const PAGES_PER_FALLBACK_CHAPTER = 12;
// A vertical gap between consecutive lines bigger than this multiple of the
// page's typical line-to-line gap is treated as a paragraph break.
const PARAGRAPH_GAP_RATIO = 1.5;

interface RawLine {
  pageIndex: number;
  text: string;
  fontSize: number;
  y: number;
}

async function extractPageLines(
  page: pdfjsLib.PDFPageProxy,
  pageIndex: number,
): Promise<RawLine[]> {
  const textContent = await page.getTextContent();
  const lines: RawLine[] = [];

  let parts: string[] = [];
  let maxFontSize = 0;
  let firstY: number | null = null;

  const flush = () => {
    const text = parts.join('').trim();
    if (text) {
      lines.push({ pageIndex, text, fontSize: maxFontSize, y: firstY ?? 0 });
    }
    parts = [];
    maxFontSize = 0;
    firstY = null;
  };

  for (const item of textContent.items) {
    if (!('str' in item)) continue; // TextMarkedContent, not actual text
    const textItem = item as TextItem;
    if (firstY === null) firstY = textItem.transform[5];
    // transform = [scaleX, skewX, skewY, scaleY, translateX, translateY];
    // hypot(skewY, scaleY) approximates the glyph's rendered font size
    // regardless of rotation, which plain scaleY alone would get wrong.
    const fontSize = Math.hypot(textItem.transform[2], textItem.transform[3]);
    maxFontSize = Math.max(maxFontSize, fontSize);
    parts.push(textItem.str);
    if (textItem.hasEOL) flush();
  }
  flush();

  return lines;
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** Groups a slice of same-chapter lines into paragraph text strings using vertical-gap + page-boundary heuristics. */
function groupIntoParagraphs(lines: RawLine[]): string[] {
  if (lines.length === 0) return [];

  // Typical line-to-line vertical gap, computed per page then averaged, so
  // paragraph breaks are judged relative to that page's own line spacing.
  const gapsByPage = new Map<number, number[]>();
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1];
    const curr = lines[i];
    if (prev.pageIndex !== curr.pageIndex) continue;
    const gap = prev.y - curr.y;
    if (gap > 0) {
      const arr = gapsByPage.get(curr.pageIndex) ?? [];
      arr.push(gap);
      gapsByPage.set(curr.pageIndex, arr);
    }
  }
  const typicalGapByPage = new Map<number, number>();
  for (const [pageIndex, gaps] of gapsByPage) {
    typicalGapByPage.set(pageIndex, median(gaps));
  }
  const fallbackTypicalGap = median([...typicalGapByPage.values()]) || 12;

  const paragraphs: string[] = [];
  let current: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prev = lines[i - 1];
    let isNewParagraph = i === 0;

    if (prev) {
      if (prev.pageIndex !== line.pageIndex) {
        isNewParagraph = true;
      } else {
        const gap = prev.y - line.y;
        const typicalGap = typicalGapByPage.get(line.pageIndex) ?? fallbackTypicalGap;
        if (gap > typicalGap * PARAGRAPH_GAP_RATIO) isNewParagraph = true;
      }
    }

    if (isNewParagraph && current.length > 0) {
      paragraphs.push(current.join(' '));
      current = [];
    }
    current.push(line.text);
  }
  if (current.length > 0) paragraphs.push(current.join(' '));

  return paragraphs;
}

interface RawChapter {
  title: string;
  lines: RawLine[];
}

function splitIntoChapters(lines: RawLine[], bodyFontSize: number): RawChapter[] {
  const headingIndexes = new Set<number>();
  lines.forEach((line, i) => {
    if (line.fontSize >= bodyFontSize * HEADING_FONT_RATIO && line.text.length <= HEADING_MAX_CHARS) {
      headingIndexes.add(i);
    }
  });

  if (headingIndexes.size === 0) {
    // No font-based heading signal anywhere in the document — fall back to
    // fixed-size page groups instead of forcing a single giant chapter.
    const chapters: RawChapter[] = [];
    const pageIndexes = [...new Set(lines.map((l) => l.pageIndex))].sort((a, b) => a - b);
    for (let i = 0; i < pageIndexes.length; i += PAGES_PER_FALLBACK_CHAPTER) {
      const pageGroup = new Set(pageIndexes.slice(i, i + PAGES_PER_FALLBACK_CHAPTER));
      chapters.push({
        title: `Chapter ${chapters.length + 1}`,
        lines: lines.filter((l) => pageGroup.has(l.pageIndex)),
      });
    }
    return chapters;
  }

  const chapters: RawChapter[] = [];
  let current: RawChapter | null = null;

  lines.forEach((line, i) => {
    if (headingIndexes.has(i)) {
      if (current) chapters.push(current);
      current = { title: line.text, lines: [] };
      return;
    }
    if (!current) {
      // Body text before the first detected heading (e.g. a title page).
      current = { title: 'Chapter 1', lines: [] };
    }
    current.lines.push(line);
  });
  if (current) chapters.push(current);

  return chapters;
}

export interface PdfParseResult {
  book: Book;
}

export async function parsePdf(
  data: ArrayBuffer,
  opts: { id: string; fileNameHint?: string },
): Promise<Book> {
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;

  const metadata = await pdf.getMetadata().catch(() => null);
  const infoTitle = (metadata?.info as { Title?: string } | undefined)?.Title?.trim();
  const infoAuthor = (metadata?.info as { Author?: string } | undefined)?.Author?.trim();

  const pageLineArrays: RawLine[][] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    pageLineArrays.push(await extractPageLines(page, pageNum - 1));
  }

  const pageLinesForHeuristics: PageLines[] = pageLineArrays.map((lines, pageIndex) => ({
    pageIndex,
    lines: lines.map((l) => l.text),
  }));
  const repeatingNormalizedLines = computeRepeatingNormalizedLines(pageLinesForHeuristics);

  const flatLines = pageLineArrays
    .flat()
    .filter((line) => !isHeaderFooterLine(line.text, repeatingNormalizedLines));

  const bodyFontSize = median(flatLines.map((l) => l.fontSize)) || 12;
  const rawChapters = splitIntoChapters(flatLines, bodyFontSize);

  let cursor = 0;
  const chapters: Chapter[] = rawChapters.map((rawChapter) => {
    const paragraphTexts = groupIntoParagraphs(rawChapter.lines);
    const paragraphs: Paragraph[] = paragraphTexts.map((text) => {
      const { sentences, endOffset } = segmentParagraph(text, cursor);
      cursor = endOffset + 2; // "\n\n" paragraph separator, see models/Book.ts
      return { sentences };
    });
    return { title: rawChapter.title, paragraphs };
  });

  const sampleText = flatLines
    .slice(0, 200)
    .map((l) => l.text)
    .join(' ');

  return {
    id: opts.id,
    title: infoTitle || opts.fileNameHint || 'Untitled',
    author: infoAuthor || undefined,
    language: detectLanguage(sampleText),
    chapters,
  };
}
