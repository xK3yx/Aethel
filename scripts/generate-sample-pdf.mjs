// Builds a trivial-but-realistic sample PDF fixture for the Phase 2 parse test
// harness. Hand-rolled (no PDF library) using base-14 Helvetica text operators
// only, since embedding a real font just to test extraction isn't worth it.
//
// Deliberately includes, to exercise PdfParser.ts's heuristics:
//  - A header line ("AETHEL SAMPLE BOOK") and footer ("Page N") repeated on
//    every page, at a smaller font size, to test header/footer stripping.
//  - Three chapter headings at ~1.8x the body font size, to test font-jump
//    chapter detection.
//  - Multi-line paragraphs with a bigger vertical gap between paragraphs than
//    between lines within a paragraph, to test paragraph grouping.
//  - Abbreviations ("Dr.", "Capt.") and decimals ("3.6", "0.2") in body text,
//    to test sentenceSegmenter.ts.
import { writeFileSync, mkdirSync } from 'node:fs';

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const HEADER_TEXT = 'AETHEL SAMPLE BOOK';
const BODY_FONT_SIZE = 11;
const HEADING_FONT_SIZE = 20;
const SMALL_FONT_SIZE = 9;
const LINE_GAP = 14;
const PARAGRAPH_GAP = 26;

// Manually "wrapped" to plausible line lengths — this fixture doesn't need a
// real layout engine, just believable multi-line paragraphs.
const CHAPTERS = [
  {
    title: 'Chapter I: Fragments of Sky',
    pages: [
      [
        [
          'Capt. Mireille Sato watched the debris field drift across the display,',
          'each fragment tagged with a velocity and a probability of collision.',
          'None of the numbers, not even the 0.2 percent outliers, felt real to her.',
        ],
        [
          'The station had been silent for 3.6 hours, longer than any drill had',
          'ever run. She checked the manifest again, as if it might have changed.',
        ],
      ],
      [
        [
          'Dr. Prentiss arrived without knocking, breathless, holding a printout',
          'that trembled slightly in his hand. He did not sit down.',
        ],
        [
          'Somewhere below them, past 12.4 kilometers of cable and pressure hull,',
          'something had started transmitting again, on a frequency no one used.',
        ],
      ],
    ],
  },
  {
    title: 'Chapter II: The Long Descent',
    pages: [
      [
        [
          'The elevator car fell for what felt like an hour, though the clock',
          'insisted it was only 4.1 minutes. Capt. Sato counted the clicks.',
        ],
        [
          'At the bottom, the air tasted like metal and old rain. Dr. Prentiss',
          'switched on his lamp, and the tunnel swallowed the light whole.',
        ],
      ],
      [
        [
          'They found the first marker at 0.8 kilometers in, a single scratch',
          'in the rock, deliberate, deep, unmistakably not natural.',
        ],
        [
          'Neither of them said what they were both thinking. The second marker,',
          'when it came, answered the question anyway.',
        ],
      ],
    ],
  },
  {
    title: 'Chapter III: What the Static Knew',
    pages: [
      [
        [
          'The signal, when they finally isolated it, was not a signal at all.',
          'It was a heartbeat, slow, patient, keeping its own kind of time.',
        ],
        [
          'Capt. Sato recorded 6.0 hours of it before she let herself sleep,',
          'and even then the rhythm followed her down into her dreams.',
        ],
      ],
    ],
  },
];

function pdfEscape(text) {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function buildPageContent({ pageNumber, chapterTitle, paragraphs }) {
  const ops = [];

  ops.push('BT', `/F1 ${SMALL_FONT_SIZE} Tf`, `72 ${PAGE_HEIGHT - 40} Td`, `(${pdfEscape(HEADER_TEXT)}) Tj`, 'ET');

  let y = PAGE_HEIGHT - 90;
  if (chapterTitle) {
    ops.push('BT', `/F1 ${HEADING_FONT_SIZE} Tf`, `72 ${y} Td`, `(${pdfEscape(chapterTitle)}) Tj`, 'ET');
    y -= 40;
  }

  ops.push('BT', `/F1 ${BODY_FONT_SIZE} Tf`, `72 ${y} Td`);
  let firstLineOverall = true;
  for (const paragraph of paragraphs) {
    paragraph.forEach((line, lineIndex) => {
      if (!firstLineOverall) {
        ops.push(`0 -${lineIndex === 0 ? PARAGRAPH_GAP : LINE_GAP} Td`);
      }
      ops.push(`(${pdfEscape(line)}) Tj`);
      firstLineOverall = false;
    });
  }
  ops.push('ET');

  ops.push('BT', `/F1 ${SMALL_FONT_SIZE} Tf`, '72 30 Td', `(Page ${pageNumber}) Tj`, 'ET');

  return ops.join('\n');
}

// Flatten chapters into a page list.
const pages = [];
for (const chapter of CHAPTERS) {
  chapter.pages.forEach((paragraphs, i) => {
    pages.push({ chapterTitle: i === 0 ? chapter.title : null, paragraphs });
  });
}

// --- PDF object serialization -----------------------------------------------
const chunks = [];
let offset = 0;
const objectOffsets = [];

function push(str) {
  const buf = Buffer.from(str, 'utf8');
  chunks.push(buf);
  offset += buf.length;
}

function pushObject(num, body) {
  objectOffsets[num] = offset;
  push(`${num} 0 obj\n${body}\nendobj\n`);
}

const NUM_PAGES = pages.length;
const CATALOG_NUM = 1;
const PAGES_NUM = 2;
const FONT_NUM = 3;
const FIRST_PAGE_OBJ_NUM = 4;
const FIRST_CONTENT_OBJ_NUM = FIRST_PAGE_OBJ_NUM + NUM_PAGES;

push('%PDF-1.4\n');

pushObject(CATALOG_NUM, `<< /Type /Catalog /Pages ${PAGES_NUM} 0 R >>`);

const kids = Array.from({ length: NUM_PAGES }, (_, i) => `${FIRST_PAGE_OBJ_NUM + i} 0 R`).join(' ');
pushObject(PAGES_NUM, `<< /Type /Pages /Kids [${kids}] /Count ${NUM_PAGES} >>`);

pushObject(FONT_NUM, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

pages.forEach((page, i) => {
  const pageObjNum = FIRST_PAGE_OBJ_NUM + i;
  const contentObjNum = FIRST_CONTENT_OBJ_NUM + i;
  pushObject(
    pageObjNum,
    `<< /Type /Page /Parent ${PAGES_NUM} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${FONT_NUM} 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
  );
});

pages.forEach((page, i) => {
  const contentObjNum = FIRST_CONTENT_OBJ_NUM + i;
  const content = buildPageContent({
    pageNumber: i + 1,
    chapterTitle: page.chapterTitle,
    paragraphs: page.paragraphs,
  });
  const contentBytes = Buffer.byteLength(content, 'utf8');
  pushObject(contentObjNum, `<< /Length ${contentBytes} >>\nstream\n${content}\nendstream`);
});

const totalObjects = FIRST_CONTENT_OBJ_NUM + NUM_PAGES; // object numbers are 1-indexed; this is count of used slots + 1
const xrefOffset = offset;

// Each entry must be exactly 20 bytes: 10-digit offset, space, 5-digit
// generation, space, keyword, 2-byte EOL — no extra trailing space.
let xrefEntries = '0000000000 65535 f\r\n';
for (let num = 1; num < totalObjects; num++) {
  xrefEntries += `${String(objectOffsets[num]).padStart(10, '0')} 00000 n\r\n`;
}
push(`xref\n0 ${totalObjects}\n${xrefEntries}`);

push(`trailer\n<< /Size ${totalObjects} /Root ${CATALOG_NUM} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

mkdirSync('public/dev-fixtures', { recursive: true });
writeFileSync('public/dev-fixtures/sample.pdf', Buffer.concat(chunks));
console.log(`Generated public/dev-fixtures/sample.pdf (${NUM_PAGES} pages, ${CHAPTERS.length} chapters)`);
