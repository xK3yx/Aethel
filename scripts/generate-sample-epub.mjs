// Builds a trivial-but-realistic sample EPUB fixture for the Phase 2 parse
// test harness (dev-only route at /dev/parse-test). AETHEL_SPEC.md explicitly
// allows generating a trivial sample when the user hasn't supplied real files.
// Prose intentionally includes abbreviations ("Dr.", "Mr.", "Prof.") and
// decimals ("0.05", "1.2") to exercise sentenceSegmenter.ts's abbreviation
// handling, and three chapters with real TOC labels to exercise EpubParser's
// nav-title lookup.
import { writeFileSync, mkdirSync } from 'node:fs';
import { createZip } from './lib/zip.mjs';

const CHAPTERS = [
  {
    title: 'The Beginning',
    file: 'chapter1.xhtml',
    paragraphs: [
      'Dr. Elena Voss stood at the edge of the observatory, her breath visible in the cold night air. She had waited three years for this moment. The telescope, aligned to within 0.05 degrees of its target, began its slow rotation.',
      'It was not the first time she had doubted her calculations, and it would not be the last. Mr. Aldous Kane, her longtime collaborator, watched from the doorway, arms crossed, saying nothing at all.',
    ],
  },
  {
    title: 'Signals',
    file: 'chapter2.xhtml',
    paragraphs: [
      'The data arrived in short, insistent bursts. Each pulse lasted 0.3 seconds, followed by a pause of exactly 1.2 seconds, too regular to be noise, she thought. Prof. Kane muttered something about interference, then fell silent.',
      'By dawn they had recorded over four hundred pulses. Some were faint; others were not. The pattern, whatever it was, refused to repeat.',
    ],
  },
  {
    title: 'The Answer',
    file: 'chapter3.xhtml',
    paragraphs: [
      'Three days later, the answer arrived, not as a signal but as silence. The dish had gone quiet, and no amount of recalibration brought it back. Dr. Voss did not sleep that night, nor the one after.',
      "In the morning she wrote a single line in her notebook: it had been listening all along. Whether anyone would believe her was, for now, someone else's problem.",
    ],
  },
];

const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;

function chapterXhtml(chapter) {
  const body = chapter.paragraphs.map((p) => `    <p>${p}</p>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>${chapter.title}</title></head>
  <body>
    <h1>${chapter.title}</h1>
${body}
  </body>
</html>
`;
}

const manifestItems = CHAPTERS.map(
  (c, i) => `    <item id="chap${i + 1}" href="${c.file}" media-type="application/xhtml+xml"/>`,
).join('\n');
const spineItems = CHAPTERS.map((_, i) => `    <itemref idref="chap${i + 1}" linear="yes"/>`).join(
  '\n',
);

const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:aethel-sample-epub-0001</dc:identifier>
    <dc:title>Aethel Sample: Signal and Silence</dc:title>
    <dc:creator>A. Test Author</dc:creator>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
${manifestItems}
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
  </manifest>
  <spine toc="ncx">
${spineItems}
  </spine>
</package>
`;

const navItems = CHAPTERS.map((c) => `      <li><a href="${c.file}">${c.title}</a></li>`).join(
  '\n',
);
const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <head><title>Table of Contents</title></head>
  <body>
    <nav epub:type="toc" id="toc">
      <ol>
${navItems}
      </ol>
    </nav>
  </body>
</html>
`;

const ncxPoints = CHAPTERS.map(
  (c, i) => `    <navPoint id="navPoint-${i + 1}" playOrder="${i + 1}">
      <navLabel><text>${c.title}</text></navLabel>
      <content src="${c.file}"/>
    </navPoint>`,
).join('\n');
const tocNcx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="urn:uuid:aethel-sample-epub-0001"/>
  </head>
  <docTitle><text>Aethel Sample: Signal and Silence</text></docTitle>
  <navMap>
${ncxPoints}
  </navMap>
</ncx>
`;

const entries = [
  { name: 'mimetype', data: Buffer.from('application/epub+zip', 'ascii') },
  { name: 'META-INF/container.xml', data: Buffer.from(containerXml, 'utf8') },
  { name: 'OEBPS/content.opf', data: Buffer.from(contentOpf, 'utf8') },
  { name: 'OEBPS/nav.xhtml', data: Buffer.from(navXhtml, 'utf8') },
  { name: 'OEBPS/toc.ncx', data: Buffer.from(tocNcx, 'utf8') },
  ...CHAPTERS.map((c) => ({
    name: `OEBPS/${c.file}`,
    data: Buffer.from(chapterXhtml(c), 'utf8'),
  })),
];

mkdirSync('public/dev-fixtures', { recursive: true });
writeFileSync('public/dev-fixtures/sample.epub', createZip(entries));
console.log('Generated public/dev-fixtures/sample.epub');
