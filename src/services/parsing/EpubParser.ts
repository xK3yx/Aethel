import ePub, { type EpubNavItem } from 'epubjs';
import type { Book, Chapter, Paragraph } from '../../models/Book';
import { segmentParagraph } from './sentenceSegmenter';
import { detectLanguage } from './languageDetect';

function findNavLabel(toc: EpubNavItem[], href: string): string | undefined {
  for (const item of toc) {
    // Nav hrefs can carry a fragment (e.g. "chap1.xhtml#s1"); spine hrefs don't.
    if (item.href === href || item.href.split('#')[0] === href) return item.label.trim();
    if (item.subitems) {
      const nested = findNavLabel(item.subitems, href);
      if (nested) return nested;
    }
  }
  return undefined;
}

// EPUB XHTML carries real block structure, unlike PDF — read each block-level
// element as one paragraph rather than re-deriving structure heuristically.
const BLOCK_SELECTOR = 'p, li, blockquote, h1, h2, h3, h4, h5, h6';

function splitIntoParagraphTexts(root: Element): string[] {
  const blocks = Array.from(root.querySelectorAll(BLOCK_SELECTOR));
  const source = blocks.length > 0 ? blocks : [root];
  return source
    .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter((text) => text.length > 0);
}

export async function parseEpub(
  data: ArrayBuffer,
  opts: { id: string; fileNameHint?: string },
): Promise<Book> {
  const book = ePub(data);
  await book.ready;

  const [metadata, navigation] = await Promise.all([
    book.loaded.metadata,
    book.loaded.navigation,
  ]);

  let cursor = 0;
  const chapters: Chapter[] = [];
  const sampleParts: string[] = [];

  for (const section of book.spine.spineItems) {
    // Non-linear sections (e.g. standalone footnote/endnote pages) aren't
    // main reading-order content.
    if (!section.linear) continue;

    const root = await section.load(book.load.bind(book));
    const paragraphTexts = splitIntoParagraphTexts(root);
    section.unload();

    if (paragraphTexts.length === 0) continue;

    const title = findNavLabel(navigation.toc, section.href) ?? `Chapter ${chapters.length + 1}`;

    const paragraphs: Paragraph[] = paragraphTexts.map((text) => {
      const { sentences, endOffset } = segmentParagraph(text, cursor);
      cursor = endOffset + 2; // "\n\n" paragraph separator, see models/Book.ts
      return { sentences };
    });

    chapters.push({ title, paragraphs });
    if (sampleParts.join(' ').length < 2000) sampleParts.push(paragraphTexts[0]);
  }

  const result: Book = {
    id: opts.id,
    title: metadata.title?.trim() || opts.fileNameHint || 'Untitled',
    author: metadata.creator?.trim() || undefined,
    language: detectLanguage(sampleParts.join(' ')),
    chapters,
  };

  book.destroy();
  return result;
}
