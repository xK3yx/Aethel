// Design tokens for Aethel: dark-first, Material 3-inspired, single accent color,
// greyscale everywhere else. These are the source of truth in TypeScript (used by
// code that needs raw values, e.g. canvas/SVG-drawn book covers); the same values
// are mirrored as CSS custom properties in `src/index.css` (`@theme` block) so
// Tailwind utility classes (bg-accent, text-muted, etc.) stay in sync.

export const colors = {
  dark: {
    bg: '#0b0b0d',
    bgElevated: '#18181b',
    surface: '#212126',
    surfaceHover: '#2a2a30',
    border: '#2c2c33',
    fg: '#f2f2f3',
    fgMuted: '#a1a1aa',
    fgSubtle: '#6b6b73',
    accent: '#f5a623',
    accentFg: '#1a1200',
  },
  light: {
    bg: '#fafafa',
    bgElevated: '#ffffff',
    surface: '#f2f2f3',
    surfaceHover: '#e7e7ea',
    border: '#dcdce0',
    fg: '#18181b',
    fgMuted: '#52525b',
    fgSubtle: '#8b8b93',
    accent: '#b9740f',
    accentFg: '#fffaf0',
  },
} as const;

// Material 3-ish type scale, trimmed to what a reading/library app needs.
export const typeScale = {
  displayLg: { size: '3rem', lineHeight: '3.5rem', weight: '600' },
  headline: { size: '1.75rem', lineHeight: '2.25rem', weight: '600' },
  title: { size: '1.25rem', lineHeight: '1.75rem', weight: '600' },
  body: { size: '1rem', lineHeight: '1.6rem', weight: '400' },
  bodyLg: { size: '1.125rem', lineHeight: '1.85rem', weight: '400' },
  label: { size: '0.875rem', lineHeight: '1.25rem', weight: '500' },
  caption: { size: '0.75rem', lineHeight: '1rem', weight: '400' },
} as const;

export const spacing = {
  xs: '0.25rem',
  sm: '0.5rem',
  md: '1rem',
  lg: '1.5rem',
  xl: '2rem',
  xxl: '3rem',
} as const;

export const radius = {
  sm: '0.375rem',
  md: '0.75rem',
  lg: '1.25rem',
  full: '9999px',
} as const;

export type ThemeMode = 'dark' | 'light';
