// Generated book covers stay within the app's single-accent design system:
// rather than a full rainbow, each cover gets a deterministic *tint* of the
// same accent hue (hue jitter within a narrow band), so the library reads as
// a tonal palette (Material 3-style) instead of breaking the greyscale+accent
// rule from theme/tokens.ts.

const ACCENT_HUE = 39; // hue of --color-accent (#f5a623) in HSL
const HUE_JITTER_RANGE = 36; // ± degrees

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs((2 * l) / 100 - 1)) * (s / 100);
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l / 100 - c / 2;
  let [r, g, b] = [0, 0, 0];
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export interface CoverColors {
  background: string;
  foreground: string;
}

/** Deterministic tonal background for a book's generated typographic cover. */
export function coverColorsForId(id: string): CoverColors {
  const hash = hashString(id);
  const hue = (ACCENT_HUE - HUE_JITTER_RANGE + (hash % (HUE_JITTER_RANGE * 2))) % 360;
  return {
    background: hslToHex(hue, 38, 22),
    foreground: hslToHex(hue, 55, 88),
  };
}
