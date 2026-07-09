// Generates solid-color placeholder PWA icons (no image-lib dependency).
// Replace public/icons/*.png with real artwork before shipping (see Phase 8).
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

// Draws a simple monogram: accent-colored square with a lighter centered "A" glyph block.
function makeIcon(size, { bg, fg }) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const mid = size / 2;
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      // crude "A" glyph via a triangle-ish mask in the center 60% of the icon
      const nx = (x - mid) / (size * 0.3);
      const ny = (y - size * 0.72) / (size * 0.44);
      const inStroke =
        Math.abs(Math.abs(nx) - Math.max(0, 1 - ny * 0.9)) < 0.16 && ny > -1 && ny < 1;
      const crossbar = Math.abs(ny + 0.05) < 0.09 && Math.abs(nx) < 0.65 && ny > -1 && ny < 1;
      const isFg = inStroke || crossbar;
      const [r, g, b] = isFg ? fg : bg;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = deflateSync(raw);
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return png;
}

// Aethel accent (amber-ish) on near-black, matching theme/tokens.ts
const BG = [0x18, 0x18, 0x1b]; // --color-bg-elevated
const FG = [0xf5, 0xa6, 0x23]; // --color-accent

mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(`public/icons/icon-${size}.png`, makeIcon(size, { bg: BG, fg: FG }));
}
// Maskable variant: same art, PWA manifest marks it "maskable" separately so OS can safe-zone crop it.
writeFileSync('public/icons/maskable-512.png', makeIcon(512, { bg: BG, fg: FG }));

console.log('Generated placeholder PWA icons in public/icons/');
