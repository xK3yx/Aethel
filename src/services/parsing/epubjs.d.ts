// epubjs ships no type definitions. This is a hand-written declaration limited
// to the exact surface EpubParser.ts uses, verified against epubjs@0.3.93
// source (src/epub.js, src/book.js, src/spine.js, src/section.js,
// src/navigation.js, src/packaging.js) rather than guessed — kept narrow on
// purpose so it doesn't silently drift from the real (larger, undocumented) API.
declare module 'epubjs' {
  export interface EpubNavItem {
    id?: string;
    href: string;
    label: string;
    subitems?: EpubNavItem[];
  }

  export interface EpubMetadata {
    title?: string;
    creator?: string;
    language?: string;
    description?: string;
  }

  export interface EpubSection {
    href: string;
    idref: string;
    linear: boolean;
    load(request?: (url: string) => Promise<unknown>): Promise<Element>;
    unload(): void;
  }

  export interface EpubSpine {
    spineItems: EpubSection[];
  }

  export interface EpubNavigation {
    toc: EpubNavItem[];
  }

  export interface EpubBook {
    ready: Promise<void>;
    loaded: {
      metadata: Promise<EpubMetadata>;
      navigation: Promise<EpubNavigation>;
    };
    spine: EpubSpine;
    load(url: string): Promise<unknown>;
    destroy(): void;
  }

  export default function ePub(
    input: ArrayBuffer | string,
    options?: Record<string, unknown>,
  ): EpubBook;
}
