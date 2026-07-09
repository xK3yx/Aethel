# Aethel — Build Progress

Running log kept per `AETHEL_SPEC.md`. Each phase appends a section: what was built,
key decisions, deviations, and anything deferred.

---

## Phase 1 — Scaffold, theme, PWA shell

**Built:**
- Scaffolded with `create-vite react-ts` (Vite 8, React 19, TypeScript 6).
- Installed: `react-router-dom` 7, `zustand` 5, `tailwindcss` 4 + `@tailwindcss/vite`,
  `vite-plugin-pwa` 1.3.
- Dark-first theme: single accent color (amber `#f5a623` dark / `#b9740f` light),
  greyscale scale otherwise. Tokens defined twice by design — once as CSS custom
  properties in `src/index.css` (`@theme` block, drives Tailwind utilities) and
  once as plain TS constants in `src/theme/tokens.ts` (for non-DOM consumers like
  canvas-drawn book covers in a later phase). Both must be kept in sync manually;
  noted with a comment in each file.
- Theme resolution: `store/settingsStore.ts` holds a `themePreference` of
  `'dark' | 'light' | 'system'`, persisted to localStorage via zustand's `persist`
  middleware. Defaults to `'dark'` (dark-first) rather than `'system'`, per spec.
  `theme/useApplyTheme.ts` resolves the preference and toggles a `dark`/`light`
  class on `<html>`, and live-updates on OS scheme change when preference is
  `'system'`. `prefers-reduced-motion` is respected globally in `index.css`.
- `vite-plugin-pwa` configured with `registerType: 'autoUpdate'`, a manifest
  (name/short_name "Aethel", standalone display, themed colors, 192/512 +
  maskable-512 icons), and Workbox precaching the app shell
  (`**/*.{js,css,html,svg,png,ico}`). `devOptions.enabled: true` so the SW/manifest
  are also active under `npm run dev` for easier verification.
- Placeholder icons: since no design assets exist yet, `scripts/generate-pwa-icons.mjs`
  generates real PNGs (192, 512, maskable-512) programmatically (hand-rolled PNG
  encoder using only Node's built-in `zlib`, no image-processing dependency) — a
  solid dark square with a simple amber monogram "A". **To replace with real
  artwork in Phase 8.**
- Routing skeleton: `/` → `Library`, `/read/:bookId` → `Reader`, both placeholder
  pages under a shared `Layout` (header with app name + theme toggle, `<main>`
  outlet). `Layout` reserves a `MiniPlayerSlot` component that currently renders
  `null` — the literal "empty slot" the spec asks for; Phase 5 will fill it in
  without touching `Layout`'s structure.
- `PROGRESS.md` created (this file).

**Key decisions:**
- **Tailwind v4 CSS-first config** (`@theme` in `index.css`, no `tailwind.config.js`)
  since that's the current stable Tailwind pattern — spec says to resolve latest
  stable versions and adapt if APIs differ from what's assumed.
- Renamed the "text" color role to **`fg`** (foreground) in tokens, e.g.
  `--color-fg`, `--color-fg-muted`, `--color-fg-subtle` → Tailwind utilities
  `text-fg`, `text-fg-muted`, `bg-fg`, etc. Avoids the awkward `text-text` class
  that a token literally named `text` would produce.
- No web font import (e.g. Google Fonts) — the font stack falls back to
  `ui-sans-serif/system-ui` and `ui-serif/Georgia`. Keeps the app shell fully
  offline-capable without an external network dependency, in the spirit of the
  "fully client-side" constraint.
- `create-vite`'s `--overwrite` flag deleted `AETHEL_SPEC.md` from the working
  directory during scaffold (it doesn't special-case pre-existing plain files).
  Restored verbatim from conversation context immediately after. No data lost,
  noted here so it doesn't look like an unexplained gap in history.

**Deferred:** nothing from this phase's scope.

**Verify:**
- `npm run build` — passes (`tsc -b && vite build`), emits `dist/sw.js`,
  `dist/manifest.webmanifest`, precaches 11 entries (~254 KiB).
- `npm run dev` — serves on `localhost:5173`.
- Verified in-browser via the preview tool: dark mode renders by default; theme
  toggle cycles Dark → Light → System and repaints correctly (screenshotted both);
  `/manifest.webmanifest` fetches and parses with correct name/icons/colors;
  direct navigation to `/read/test-book-123` renders the Reader placeholder with
  the `bookId` param correctly extracted; no console errors/warnings in either
  route.

🛑 **Checkpoint 1 reached — awaiting confirmation before Phase 2.**

---

## Phase 2 — Data model + parsing (PDF & EPUB)

**Built:**
- `models/Book.ts`: `Book`, `Chapter`, `Paragraph`, `Sentence`. Documented the
  book-global char-offset convention up front (paragraphs conceptually joined by
  `"\n\n"`, sentences within a paragraph by a single space) since every parser
  and the future highlighting/sync code all have to agree on it.
- `models/ReadingPosition.ts`: added now (not just Phase 7) since its shape
  (`bookId`, `chapterIndex`, `charOffset`, `updatedAt`) is dictated by the
  offset convention established here.
- `services/parsing/sentenceSegmenter.ts`: regex-based boundary detection
  (`[.!?]+` + optional closing quote/bracket + whitespace) with a small
  abbreviation table (Mr., Dr., Prof., etc., i.e., U.S., single initials like
  "J.") and a "followed by lowercase/digit" guard to avoid splitting decimals
  and abbreviations. Assigns book-global offsets per sentence.
- `services/parsing/headerFooterHeuristics.ts`: drops lines whose normalized
  form (lowercased, whitespace-collapsed, digit-runs replaced with `#`) repeats
  on >60% of pages, or that match page-number-only patterns. The `#`
  normalization is a deliberate extension beyond the literal spec text — it
  catches running headers like "Chapter 3 — Aethel" that repeat every page but
  change a number, not just byte-identical repeats. Refactored to expose
  `computeRepeatingNormalizedLines`/`isHeaderFooterLine` separately from the
  spec's `stripHeadersFooters`, so `PdfParser` can apply the same drop decision
  to its richer line objects (which carry font-size/position, needed for
  chapter detection) without losing that metadata.
- `services/parsing/PdfParser.ts`: pdf.js text extraction grouped into lines via
  `hasEOL`; font size approximated as `hypot(transform[2], transform[3])` per
  line. Chapter detection: a line is a heading candidate if its font size is
  ≥1.25× the document's median body font size and it's ≤90 chars; if **no**
  heading candidates exist anywhere (common for PDFs with no distinct heading
  styling), falls back to fixed 12-page chapters, per spec. Paragraphs are
  grouped by vertical-gap heuristic (gap between consecutive lines > 1.5× that
  page's typical line-to-line gap ⇒ new paragraph; page boundaries always break).
  Worker wired via `pdfjs-dist/build/pdf.worker.mjs?url` (the documented Vite
  pattern) — confirmed working in both dev and prod builds.
- `services/parsing/EpubParser.ts`: epubjs spine + navigation (TOC). Each
  spine item's XHTML is read via `section.load(book.load.bind(book))`; since
  EPUB carries real DOM structure, paragraphs come directly from `p, li,
  blockquote, h1–h6` elements rather than a layout heuristic. Chapter titles
  resolved by matching the spine item's href against the parsed nav TOC
  (falls back to `Chapter N` if unmatched). Non-linear spine items (e.g.
  standalone footnote pages) are skipped.
- `services/parsing/languageDetect.ts`: wraps `franc-min` (ISO 639-3 output);
  adds a small ISO-639-3→BCP-47 map (`eng`→`en`, etc.) for ~28 common languages,
  which Phase 4's voice-matching will consume via `toBcp47Prefix()`.
- Dev-only test harness: `pages/DevParseTest.tsx` at `/dev/parse-test`,
  registered in `App.tsx` only behind `import.meta.env.DEV` (tree-shaken out of
  the production bundle — confirmed via `npm run build`). Parses bundled sample
  fixtures or a user-uploaded file, and reports title/author/language, chapter/
  paragraph/sentence counts, and an explicit offset-monotonicity check.

**Sample fixtures (no files were provided, so generated per spec's fallback):**
- `scripts/generate-sample-pdf.mjs`: hand-rolled minimal PDF (no library) — 5
  pages / 3 chapters, base-14 Helvetica only. Includes a header line and a
  "Page N" footer repeated on every page (tests header/footer stripping),
  chapter headings at ~1.8× body font size (tests font-jump chapter detection),
  and body text with abbreviations (`Capt.`, `Dr.`) and decimals (`0.2`, `3.6`)
  to exercise the sentence segmenter.
- `scripts/generate-sample-epub.mjs`: hand-rolled minimal EPUB (no library) —
  3 chapters with a real nav.xhtml + toc.ncx, same kind of abbreviation/decimal
  test content.
- `scripts/lib/zip.mjs`: minimal STORED-method ZIP writer (own CRC32 impl,
  same approach as Phase 1's icon generator) used only by the EPUB fixture
  script.
- Output committed under `public/dev-fixtures/` so the harness can `fetch()`
  them in both dev and prod-preview. Small (~9 KB combined); not included in
  the PWA precache list (`vite.config.ts` globPatterns is JS/CSS/HTML/icons
  only), so they don't bloat the offline app-shell cache.

**Key decisions / deviations:**
- **epubjs version pinned to 0.3.93, not the newest 0.4.2/0.5.0-alpha.** 0.4.x
  turned out to be a from-scratch async rearchitecture (worker-bridge capable,
  `Epub`/`Book` split) that's essentially undocumented outside its own source;
  0.3.x is the well-documented "classic" API every existing epubjs tutorial and
  Vite integration guide assumes, and is what this parser is built against.
  Verified the classic API directly against `node_modules/epubjs/src/*.js`
  rather than assuming from memory.
- **Known `npm audit` finding, accepted:** `epubjs` (both 0.3.x and 0.4.x)
  depends on the vulnerable `xmldom` package for XML parsing. Verified in
  `epubjs/src/utils/core.js` that `xmldom` is only used as a fallback when the
  native browser `DOMParser` is unavailable (`typeof DOMParser === "undefined"`)
  — i.e. only in Node/SSR environments. Aethel is fully client-side and always
  runs in a real browser, so this code path never executes; the vulnerable
  parser is dead code at runtime. No non-alpha upstream fix exists. Flagged
  here rather than silently ignored, per "don't introduce security
  vulnerabilities" — but shipping it is the correct call for this architecture.
- No TypeScript types exist for `epubjs`. Wrote a narrow hand-verified ambient
  declaration (`services/parsing/epubjs.d.ts`) covering only the methods this
  app actually calls, instead of reaching for blanket `any`.
- PDF chapter/paragraph detection is heuristic by nature (explicitly expected
  by spec — "PDFs have no reliable chapter structure"). Verified against the
  synthetic fixture; real-world PDFs with unusual layouts (multi-column,
  scanned/OCR'd, decorative drop caps) may detect chapters/paragraphs less
  cleanly. Not over-engineered further per spec's own instruction.

**Deferred:** nothing from this phase's scope.

**Verify — via the `/dev/parse-test` harness against the bundled fixtures:**

| | PDF | EPUB |
|---|---|---|
| Title | sample.pdf *(no /Title in fixture)* | Aethel Sample: Signal and Silence |
| Author | — | A. Test Author |
| Language | eng | eng |
| Chapters | 3 (titles: "Chapter I: Fragments of Sky" / "II: The Long Descent" / "III: What the Static Knew") | 3 (titles: "The Beginning" / "Signals" / "The Answer") |
| Paragraphs | 10 | 9 |
| Sentences | 17 | 19 |
| Offsets monotonic | **yes** | **yes** |

Spot-checked first/last sentence text on both — correct, and abbreviations
(`Capt.`, `Dr.`) plus decimals (`0.2`, `6.0`) did **not** cause false sentence
splits. `npm run build` and `npm run lint` (oxlint) both pass clean; no console
errors in the harness.

🛑 **Checkpoint 2 reached — awaiting confirmation before Phase 3.**

---

## Phase 3 — Local storage + library UI

**Built:**
- Installed `idb` 8.0.3.
- `services/storage/BookStore.ts`: two IndexedDB object stores in one `aethel`
  database — `books` (the parsed `Book`, keyed by id) and `files` (the original
  uploaded `Blob` + filename/mime, keyed by the same id, kept for potential
  future re-parse/export). `addBook` writes both in a single readwrite
  transaction. CRUD surface: `addBook`, `listBooks`, `getBook`, `getBookFile`,
  `deleteBook`.
- `store/libraryStore.ts` (zustand): `books`, a `status` state machine
  (`idle|loading|ready|error`) instead of a bare boolean, so the UI can
  distinguish "haven't loaded yet" from "loaded, empty" from "load failed" —
  matters for picking the right empty-state vs. error-state render.
- Upload flow (`components/UploadDropzone.tsx`): drag-and-drop *and* click-to-
  browse on the same element, `accept=".pdf,.epub"`, supports dropping/
  selecting multiple files at once (each tracked independently). Per-file
  status: reading → parsing → saving → done (auto-dismisses after 2.5s) or
  error (stays visible with a Dismiss button). Rejects unsupported extensions
  and empty-text parses (0 chapters) before ever touching storage.
- `theme/coverPalette.ts`: generated typographic covers stay inside the
  single-accent design system from Phase 1 rather than going full-rainbow —
  each cover's background is a deterministic hue *jitter* (±36°) around the
  same accent hue (39°), hashed from the book id, varying saturation/lightness
  for a Material 3-style tonal palette instead of arbitrary colors.
- `components/BookCard.tsx`: cover card (title + author, generated tint) links
  to `/read/:bookId`; a Delete button appears on hover/focus.
- `pages/Library.tsx` rewritten: loads from `BookStore` on mount, shows a
  large centered `UploadDropzone` as the prominent empty-state affordance, or
  a compact dropzone above a responsive grid (`grid-cols-2` mobile up to
  `grid-cols-5` desktop) once books exist.

**Key decisions:**
- Zustand's `books` array holds full parsed `Book` objects (including every
  sentence), not just cover metadata. Simpler than a separate summary-vs-full
  model, and fine at v1's expected library size; if this becomes a problem
  with very large libraries, the fix is a summary-only list type — noted here
  rather than pre-built, per "don't over-engineer."
- Corrupt/unparseable files never reach `BookStore` — errors are caught around
  both the parse call and an explicit `chapters.length === 0` check, surfaced
  inline per-file, and don't affect any other upload in the same batch or the
  existing library.

**Deferred:** nothing from this phase's scope. (Per-book reading *progress*
display on the card is explicitly deferred to Phase 7, per spec — sync doesn't
exist yet.)

**Verify — via the running preview, exercising the real drag-and-drop path
(constructed a `DataTransfer` with a fetched fixture `File` and dispatched a
`drop` event at the dropzone, not a shortcut around the component):**
- Dropped `sample.epub` → parsed → appeared in the grid with correct title/
  author within ~1s; **reloaded the page → still there** (IndexedDB persisted).
- Dropped `sample.pdf` (no `/Title` metadata) → correctly fell back to the
  filename-derived title `"sample"`.
- Clicked Delete on the PDF entry → removed from the grid immediately;
  **reloaded the page → stayed deleted** (not just removed from in-memory state).
- Dropped a 10-byte garbage file named `corrupt.pdf` → surfaced inline as
  `"corrupt.pdf: Invalid PDF structure."` with a Dismiss button; **no crash,
  no console error, existing library entry untouched.**
- Resized to mobile width (375px) → grid drops to 2 columns as designed.
- `npm run build` and `npm run lint` both pass clean.

🛑 **Checkpoint 3 reached — awaiting confirmation before Phase 4.**

---

## Phase 4 — TTS engine

**Built:**
- `services/tts/TTSProvider.ts`: the interface — `loadSentences`, `speak`,
  `pause`, `resume`, `stop`, `skip`, `getVoices`, `setRate`/`setPitch`/
  `setVoice`, `setPreferredLanguage`, plus a `TTSCallbacks` object
  (`onSentenceStart`/`onSentenceEnd`/`onChapterEnd`/`onError`/`onVoicesChanged`).
- `services/tts/WebSpeechTTSProvider.ts`: one `SpeechSynthesisUtterance` per
  sentence, chained via `onend` (never a whole chapter in one utterance —
  stress-tested below). A monotonically increasing `generation` token guards
  every utterance's callbacks so a `cancel()` from `stop()`/`skip()`/`speak()`
  can't let a stale, superseded utterance's late-firing `onend`/`onerror`
  corrupt the new playback state.
- `services/tts/NeuralTTSProvider.ts`: stub implementing the same interface;
  every method throws `"not implemented in v1"`, documented as a future
  self-hosted FastAPI + Piper/MeloTTS backend.
- `services/tts/index.ts`: `getTTSProvider()` singleton factory — the seam
  Appendix A asks for, so swapping to `NeuralTTSProvider` later is a one-line
  change here, nowhere else.
- `store/playerStore.ts`: zustand store wiring UI ↔ provider — `bookId`,
  `chapterIndex`, `sentences`, `sentenceIndex`, `isPlaying`, `isPaused`,
  `rate`, `pitch`, `voiceURI`, `voices`, `error`, plus an `onChapterEnd` hook
  Phase 5 will use for auto-advance / sleep-timer's "stop at chapter end".
- Dev-only harness `pages/DevTtsTest.tsx` at `/dev/tts-test` (same
  `import.meta.env.DEV`-gated pattern as Phase 2's harness): loads the sample
  EPUB's real chapters, plus a "stress-test chapter" button that concatenates
  **all 19 sentences across all 3 chapters into one queue** specifically to
  exceed Chrome's ~15s single-utterance cutoff by a wide margin, with a live
  timestamped event log for verifying continuity.

**Voice handling (spec's "async loading" and "voice variability" requirements):**
- Confirmed live in this environment: `getVoices()` returns **0** voices
  immediately on load, **3** (Windows SAPI: David/Mark/Zira) after
  `voiceschanged` fires ~1s later — exactly the async-load behavior the spec
  warned about. `WebSpeechTTSProvider` reads both and re-emits via
  `onVoicesChanged`; nothing assumes voices are ready synchronously.
- Default voice resolution order: explicit user pick → first voice whose
  `lang` prefix matches the book's detected language (via Phase 2's
  `toBcp47Prefix`) → engine's marked default → first available. No voice name
  is ever hardcoded.

**A real bug found and fixed during verification — pause()/resume() hang:**
Initial implementation called the native `speechSynthesis.pause()`/`.resume()`
directly, per the obvious reading of the Web Speech API. Testing it live (not
just code review) reproduced a well-known Chrome-on-Windows bug: after one
pause→resume cycle, `speechSynthesis.speaking` gets stuck reporting `true`
forever and `onend` never fires again for any subsequent utterance — playback
silently hangs mid-chapter with no error. Caught via the harness's stress-test
chapter: after a pause/resume, the sentence counter simply stopped advancing
while `speechSynthesis.speaking` stayed `true` for 15+ seconds.

**Fix:** stopped using the native `pause()`/`resume()` entirely.
`WebSpeechTTSProvider.pause()` now remembers the current sentence index and
calls `cancel()` (the same reliable primitive `stop()`/`skip()` already use);
`resume()` just re-`speak()`s from that remembered index. Trade-off: resuming
restarts the current sentence from its beginning rather than mid-word — a
minor cost for sentence-length utterances, in exchange for pause/resume
actually working. Re-tested after the fix: paused mid-stress-test, waited 3s
(frozen, confirmed no silent advancement), resumed, and the chapter completed
all 19 sentences with no hang. Documented in the provider's class-level
comment as heuristic #4 alongside the other three known Web Speech quirks.

**Key decisions:**
- **No native multi-utterance look-ahead.** Considered pre-queuing 2
  utterances into the browser's own speech queue for a smoother inter-sentence
  gap, but rejected it: Chrome's pause/resume bugs are worse with a
  multi-item native queue, and it would make "rate/pitch/voice changes take
  effect on the next sentence" (an explicit verify criterion) unreliable,
  since an already-queued utterance has already captured old settings.
  Instead, each utterance is constructed just-in-time inside the prior one's
  `onend`, always reading current rate/pitch/voice at that moment — verified
  live by changing the voice mid-playback and confirming no errors and correct
  application going forward.
- `playerStore`'s `sentenceIndex` is not reset on natural chapter-end (only
  `stop()` resets it to -1) — pressing Play again after a chapter finishes
  resumes are a deliberate no-op past the last sentence rather than silently
  restarting from 0, since Phase 5's chapter-auto-advance will own what
  "finished" should trigger next, not the provider itself.

**Deferred:** nothing from this phase's scope. (Inter-sentence pause length
for tone presets is Phase 5's job per spec; the queueing mechanism here is
already structured so adding it is a delay before the next `speakSentence`
call, not a refactor.)

**Verify — via `/dev/tts-test` against real Web Speech playback (Windows SAPI
voices), not mocked:**
- Stress-test chapter (19 sentences, all 3 chapters concatenated) played
  start-to-finish with a strictly sequential, gap-free event log (`sentence
  0/18` at 19989ms → `sentence 18/18` at 125736ms — **106 seconds**, ~7x
  Chrome's 15s single-utterance cutoff) and correctly fired chapter-end
  (`stopped — sentence 19/19`) after the last one.
- Paused mid-stream, confirmed frozen for 3s (`speechSynthesis.speaking`
  true but sentence index genuinely not advancing), resumed, playback
  continued correctly through to the end — the exact scenario that hung
  before the fix above.
- Skip forward and skip backward both confirmed moving exactly ±1 sentence
  from a paused (frozen) state, avoiding the ambiguity of polling during
  active short-sentence playback.
- Changed voice mid-session (David → Mark) and pressed Play again — no
  errors, new voice applied going forward.
- Zero console errors across the entire test session.
- `npm run lint` (oxlint) and `npm run build` both pass clean.

🛑 **Checkpoint 4 reached — awaiting confirmation before Phase 5.**

---

## Phase 5 — Reader view, highlighting, mini-player, tone presets, sleep timer

**Built:**
- `pages/Reader.tsx` rewritten: loads the `Book` from `BookStore` by route
  `bookId`, but **only if the persistent player doesn't already have this book
  loaded** (`playerStore.bookId !== routeBookId`) — otherwise it just renders
  from existing player state, so navigating away mid-playback and back doesn't
  reset position. Renders chapter → paragraph → sentence structure; each
  sentence is a `<span>`, each word inside it its own clickable `<span>`
  (`utils/tokenizeWords.ts`) for tap-to-define. The currently-spoken sentence
  gets a highlight class and an auto-scroll `scrollIntoView({block:'center'})`,
  using `'auto'` instead of `'smooth'` when `prefers-reduced-motion` is set.
  Prev/next chapter buttons at the top.
- `components/VocabPopover.tsx`: shell popover (word + close button, closes on
  outside click or Escape) with a placeholder "Definitions arrive in a later
  phase" body — Phase 6 wires the real Free Dictionary API call into this
  same component without touching its positioning/open-close logic.
- `components/MiniPlayer.tsx`: rendered from `Layout.tsx` (replacing Phase 1's
  empty slot) so it's mounted for the whole app lifetime, not per-route —
  reads the module-level `playerStore`/TTS singleton, so it keeps controlling
  playback regardless of which page is mounted. Play/pause, sentence scrubber,
  prev/next-sentence buttons, speed slider, tone-preset selector, voice picker,
  sleep-timer menu. Renders nothing until a book has been opened at least once.
- `services/tts/tonePresets.ts`: Neutral/Calm/Academic/Dramatic, each a
  `{rate, pitch, pauseMs}` bundle. Every UI surface exposing the selector
  carries `TONE_PRESET_DISCLAIMER` ("parameter presets... not neural or
  emotional voice synthesis") as a tooltip/aria-label, per the spec's honesty
  constraint.
- Extended `TTSProvider`/`WebSpeechTTSProvider` with `setInterSentencePauseMs()`
  — inserts a `setTimeout` delay between sentences inside the existing
  generation-token-guarded chain from Phase 4 (no new failure mode introduced,
  reuses the same staleness guard).
- `store/sleepTimerStore.ts`: `mode: 'off' | 'minutes' | 'chapterEnd'`.
  Minutes mode is a real wall-clock `setTimeout` that calls
  `playerStore.pause()`. Chapter-end mode is just a flag — `playerStore`'s
  internal `onChapterEnd` handler (registered once, at store creation, not
  per-page) checks `sleepTimerStore.getState().mode` on every natural chapter
  completion: if `'chapterEnd'`, it cancels the flag and stops instead of
  advancing; otherwise it auto-advances to the next chapter if one exists.
  This auto-advance is also how "keep reading across chapters" works day to
  day, not just a sleep-timer detail.
- `playerStore` extended with `bookTitle`, `chapters` (the full book, not just
  the current chapter — required so chapter-end logic works no matter which
  page is mounted), `tonePreset`, and a `goToChapter(index, autoPlay)` action.

**A real bug found and fixed during verification — sleep-timer countdown
label off by up to a minute.** `SleepTimerMenu`'s countdown used a `now` value
refreshed only every 30s; clicking "Stop after 5 min" could immediately show
"Sleep: 6m left" if `now` happened to be up to 30s stale relative to when the
new deadline was computed. Fixed by refreshing `now` immediately whenever the
deadline changes, not just on the periodic tick (`useNow`'s effect now runs on
`[intervalMs, resetKey]`, calling `setNow(Date.now())` on every dependency
change in addition to the interval). Verified: label now reads "Sleep: 5m
left" immediately after selecting 5 minutes, not "6m left".

**Key decisions:**
- **Chapter-end auto-advance and the sleep-timer flag both live inside
  `playerStore`, not in `Reader.tsx`.** Early draft had `Reader` register the
  chapter-end handler via `setOnChapterEnd`, but since the mini-player must
  keep working after `Reader` unmounts (navigate to Library while playing),
  any logic depending on component-local state would break on navigation.
  Moving `chapters` into `playerStore` itself and handling advance/sleep-check
  inside the store's own TTS callback (cross-store read via
  `useSleepTimerStore.getState()`) keeps it correct regardless of what's
  mounted — verified directly (see below).
- Tone-preset selection sets `rate`/`pitch` in the store (so the speed slider
  reflects it) but doesn't create a separate "custom" state when the user
  nudges the speed slider afterward — the preset dropdown just keeps showing
  the last-selected preset name even if the raw rate has since drifted. Simple
  and matches the "don't over-engineer" instruction; the raw rate is what
  actually drives playback either way.
- Tap-to-define tokenizes on `\s+` and treats each non-space token as a word,
  including attached punctuation (e.g. "observatory,"). `cleanWordForLookup()`
  strips leading/trailing punctuation for the eventual dictionary query
  (Phase 6) while the popover still displays/positions against the exact
  clicked token.

**Deferred:** nothing from this phase's scope. (Real dictionary content in
`VocabPopover` and the chapter summary panel are explicitly Phase 6.)

**Verify — all against the real running app with actual Web Speech playback,
not mocked, including one full restart of the dev server mid-verification to
rule out stale HMR state:**
- **Highlighting + auto-scroll:** pressed Play, confirmed the correct sentence
  gets the highlight class as it starts speaking and stays within the
  viewport (`getBoundingClientRect()` checked in-bounds) as playback advances
  through multiple sentences.
- **Tone presets, quantitatively:** rather than trust the config values alone,
  measured the actual silence gap between sentences via
  `speechSynthesis.speaking` polling. **Neutral (150ms configured) measured
  160–180ms; Dramatic (600ms configured) measured 619–621ms** — both closely
  matching configuration, clearly distinct from each other.
- **Sleep timer, "N minutes" mode:** verified UI wiring — selecting "5 min"
  now correctly shows "Sleep: 5m left" (post-fix), cancels correctly via
  "Off". The `pause()`-on-fire mechanism itself is a two-line `setTimeout`
  callback, correct by inspection (not worth a real 5-minute wait to observe).
- **Sleep timer, "stop at chapter end" mode — fully empirical:** armed the
  flag while paused at the last sentence of a chapter (to avoid timing races
  with fast-finishing short sentences), pressed Play, and confirmed after the
  sentence finished: chapter title stayed on the same chapter (did **not**
  advance to the next one), playback stopped, and the sleep mode reset itself
  to `'off'` — the exact "flag checked at chapter boundary" behavior the spec
  asks for, distinct from the wall-clock mode.
- **Whole-book auto-advance:** separately observed playback continue
  unattended across all 3 chapter boundaries (Beginning → Signals → Answer)
  with sleep timer off, confirming the default "keep reading" path.
- **Mini-player persistence:** started playback in Reader, clicked the header
  logo link to navigate to Library, confirmed the mini-player remained
  mounted, showed "Pause" (not stopped), and `speechSynthesis.speaking` was
  still `true` — then paused it **from the Library page** and confirmed the
  button state updated. Playback survives route changes because it's driven
  by the module-level store/TTS singleton, not component state.
- **Tap-to-define shell:** clicking a word opens the popover positioned near
  it with the word and placeholder text; confirmed it closes on both Escape
  and outside click.
- Found and fixed one real bug (sleep-timer countdown, above) via live testing
  before it would have shipped.
- `npm run build` and `npm run lint` (oxlint) both pass clean.

**Testing-tool note (not an app bug):** `preview_click` on `<a>`/`<Link>`
elements didn't trigger React Router navigation in this environment, while
`element.click()` via `preview_eval` worked every time, as did every
non-anchor button click via `preview_click`. Confirmed via a trivial
`<Link to="/">` test — this is specific to how the tool dispatches synthetic
clicks on anchors, not a routing defect in Aethel.

🛑 **Checkpoint 5 reached — awaiting confirmation before Phase 6.**

---

## Phase 6 — Vocabulary + summaries

**Built:**
- `services/dictionary/Dictionary.ts`: `lookupWord(word)` hits the Free
  Dictionary API (`api.dictionaryapi.dev`, no key), merges phonetics/meanings
  across the (possibly multiple) returned entries, normalizes protocol-relative
  audio URLs (`//...` → `https://...`), and caps output (max 4 meanings, 3
  definitions each) to keep the popover compact. Returns `null` for a
  confirmed 404 ("not found" is a normal outcome, not an error) but *throws*
  on network/other HTTP failures, so the UI can tell "no definition exists"
  apart from "couldn't check right now" and offer a retry only for the latter.
- `services/dictionary/DictionaryCache.ts`: a second, separate IndexedDB
  database (`aethel-dictionary-cache`) from `BookStore`'s — dictionary lookups
  are unrelated to book storage and this way needed no schema-version
  coordination with it. Caches **both** successful lookups and confirmed
  "not found" results (as `null`), so repeated dead lookups don't keep
  re-hitting the API either.
- `components/VocabPopover.tsx` (Phase 5's shell) wired to real data:
  loading/found/not-found/error states, phonetic text, a 🔊 button that plays
  the cached audio URL via `new Audio(url).play()`, meanings grouped by part
  of speech with definitions and examples, and a Retry button for the error
  state (re-triggered via a token bump, not a full remount).
- `services/summary/ExtractiveSummarizer.ts`: TextRank (Mihalcea & Tarau,
  2004) implemented from scratch — no library, fully on-device. Sentences are
  graph nodes; edge weight is the original paper's word-overlap similarity
  measure; importance is computed via ~30 iterations of PageRank-style score
  propagation (damping 0.85); the top-scoring sentences are returned in their
  **original order** (not score order) so the summary reads coherently.
  Chapters with too few sentences to usefully rank just return everything.
  Reuses Phase 2's `segmentParagraph` for sentence splitting rather than
  duplicating that regex logic.
- `services/summary/AbstractiveSummarizer.ts`: delegates fully to
  `ExtractiveSummarizer` per spec ("may return extractive output with a
  coming-soon note"). Deliberately does **not** implement the optional
  bring-your-own-key LLM path — spec marks it explicitly optional/never
  required, and building key-management UI for it now would be scope creep
  for a stub phase; the interface makes it a future single-file swap.
- `services/summary/index.ts`: `getSummarizer(mode)` factory (the Appendix A
  seam) plus `sentencesToSummarizerText()` — see bug below.
- `components/SummaryPanel.tsx`: collapsible (starts collapsed), computed
  eagerly per chapter regardless of collapsed state ("generated before/at
  playback start", not deferred to when the user opens it) since extractive
  summarization is instant. Inline Extractive/Abstractive mode toggle
  persisted via `settingsStore.summarizerMode`; shows the "coming soon" note
  only in abstractive mode.

**A real bug found and fixed during verification — summary fused the chapter
heading into the first sentence.** `ExtractiveSummarizer.summarize()` takes a
plain string and re-segments it internally (per the spec's interface). Reader
was building that string by joining the chapter's already-segmented sentences
with `.join(' ')` — but a bare heading like "The Beginning" has no terminal
punctuation, so when concatenated directly against the next sentence
("Dr. Elena Voss stood…"), `sentenceSegmenter` (correctly, per its own rules)
found no boundary between them and treated it as one run-on sentence. Fixed
via `sentencesToSummarizerText()`, which appends a period to any sentence that
doesn't already end in terminal punctuation before joining. Verified: the
heading now appears as its own clean bullet.

**Deferred:** nothing from this phase's scope. (The optional user-supplied-key
LLM path for `AbstractiveSummarizer`, noted above, was never required.)

**Verify — against the real Free Dictionary API and real IndexedDB, not
mocked:**
- Clicked "silence" in the actual chapter text → popover showed phonetic
  `/ˈsaɪ.ləns/`, a working 🔊 audio button, and definitions grouped by part of
  speech (noun/verb/interjection) with examples — real API data, not a fixture.
- **Caching, checked via the network log, not just trusted:** the first click
  produced 2 requests (React StrictMode's dev-only double-invoke — confirmed
  as the explanation, not a caching bug, since a *third* click on the same
  word produced **zero** further requests and the popover rendered instantly).
- **"Not found" caching:** looked up a nonsense word directly against
  `Dictionary.ts` — got `null` back, one `404` logged in the network tab; a
  second lookup of the same word returned `null` again with **no new network
  request** — confirms negative results are cached too, not just positive ones.
- Extractive summary on two different real chapters produced coherent 3-line
  results in original reading order (spot-checked "The Beginning" and
  "The Answer" — each summary bullet is a complete, sensible sentence
  capturing real chapter content, not a fragment).
- Abstractive toggle: shows the coming-soon note, still renders the
  (extractive-fallback) summary correctly, and toggling back to extractive
  removes the note — confirmed the toggle doesn't break anything either
  direction.
- Zero console errors across the session.
- `npm run build` and `npm run lint` both pass clean.

🛑 **Checkpoint 6 reached — awaiting confirmation before Phase 7.**

---

## Phase 7 — Supabase auth + position sync

**Built:**
- `services/storage/supabaseClient.ts`: a single `supabase` client (or `null`
  if `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` aren't set), plus an
  `isSupabaseConfigured` flag every sync/auth code path checks first. With no
  env configured, the app is fully local-only — verified before any
  credentials existed (see below).
- `supabase/schema.sql`: `reading_positions` table (`user_id, book_id,
  char_offset, chapter_index, updated_at`, PK on `(user_id, book_id)`), RLS
  enabled with four policies (select/insert/update/delete) each scoped to
  `auth.uid() = user_id`, plus explicit `GRANT ... TO authenticated` (see bug
  below). Deliberately **not** granted to `anon` — every sync call already
  checks the user is signed in before touching Supabase at all, so anonymous
  requests have no legitimate reason to reach this table.
- `services/storage/PositionSyncStore.ts`: local IndexedDB cache (own small
  database, `aethel-position-sync`) keyed by `bookId`, with a `synced` flag
  per row so unpushed writes can be retried later.
- `services/storage/PositionSync.ts`: `savePosition()` writes locally first,
  always, then best-effort pushes to Supabase (silently queues on failure —
  offline-first per spec, never blocks or throws on a failed push).
  `flushPendingSyncs()` retries queued rows, called on sign-in and on the
  browser's `online` event. `loadPosition()` reconciles local vs. remote by
  `updatedAt` — **last-write-wins, intentionally simple** (comment in the
  code explains why: a single reader account across a couple of devices
  doesn't need real CRDT-grade conflict resolution).
- `store/authStore.ts`: wraps `supabase.auth.onAuthStateChange` (fires once
  immediately with the current session on subscribe, so no separate bootstrap
  call needed); `sendMagicLink(email)` calls `signInWithOtp`; triggers
  `flushPendingSyncs()` whenever a session appears.
- `components/AuthPanel.tsx`: compact header popover (same pattern as
  Phase 5's `SleepTimerMenu`) — email input + "Send magic link" when signed
  out, email + "Sign out" when signed in, and an explicit "sync isn't
  configured" message (not a blank/broken button) when Supabase env vars are
  absent.
- Wired into `pages/Reader.tsx`: on book open, `loadPosition(bookId)` resolves
  the resume spot; `findSentenceIndexForOffset()` (new util) maps the saved
  `charOffset` back to a sentence index within the resume chapter, passed to
  `playerStore.loadBook()`'s new `startSentenceIndex` param. Position is
  saved on pause, on chapter change, and on unmount (navigating away) via a
  ref-backed cleanup so the save always has the latest values, not whatever
  was current when the effect first ran.
- `.env.example` committed (blank template); real `.env` already covered by
  Phase 1's `.gitignore` — confirmed via `git status` that `.env` never shows
  up as trackable, even untracked.
- README rewritten from the Vite template default to cover local setup and
  the full Supabase setup flow (create project → run `schema.sql` → copy
  `.env.example` → restart dev server), plus the 7-day-inactivity-pause note.

**A real bug found and fixed — missing table grants.** The RLS policies alone
weren't enough: Postgres requires baseline `GRANT` privileges on a table
before it even evaluates RLS policies, and creating the table via raw SQL
(rather than the Supabase dashboard UI, which auto-grants) doesn't set these
by default. First live query against the real project failed with `42501
permission denied for table reading_positions`, independent of RLS. Fixed by
adding `grant select, insert, update, delete on table reading_positions to
authenticated;` to `schema.sql` — granted only to `authenticated`, not
`anon`, since the app never queries this table while signed out. The user ran
both the original schema and this follow-up grant in their Supabase project's
SQL editor; re-verified live afterward.

**A testing-environment limitation, not an app bug:** the preview browser
tool's top-level navigation to an external cross-origin URL
(`window.location.href = <supabase auth verify link>`) didn't produce any
observable network activity and didn't establish a session — the request
never reached Supabase (no entry in the network log at all, not even a
failed one), and a direct `fetch()` to the same verify URL was CORS-blocked
(expected — that endpoint is designed for browser redirects, not XHR). Worked
around it using `supabase.auth.verifyOtp({ token_hash, type })`, which is
Supabase's documented API for exchanging a magic-link token programmatically
instead of via redirect — extracted the `token` query param from the actual
email link the user forwarded, called `verifyOtp` directly, and it worked
immediately (session established, UI updated reactively with no reload).
**Real users clicking the link in an actual email client are unaffected** —
this workaround only exists because the specific preview automation tool
couldn't drive a real top-level cross-origin navigation, not because of
anything in Aethel's auth code. Noted here so it doesn't look like undocumented
magic if this comes up again in Phase 8's polish pass. (First magic-link
token got consumed by the failed navigation attempt before the workaround was
found — had to request a second one.)

**Key decisions:**
- `PositionSyncStore` is a separate IndexedDB database from both `BookStore`
  and `DictionaryCache` — same reasoning as Phase 6: unrelated schema
  concerns, no version-bump coupling.
- Chose `verifyOtp` as the *documented* alternative for testing rather than
  fabricating a fake session client-side — this exercises the real Supabase
  auth flow and real RLS policies, not a mock.

**Deferred:** nothing from this phase's scope.

**Verify — all against the real Supabase project the user created (not
mocked, not stubbed):**
- **Local-only mode (before any credentials existed):** confirmed the app
  works fully with `isSupabaseConfigured: false` — `AuthPanel` shows a clear
  "sync isn't configured" message instead of a broken button; play → pause →
  reload correctly resumed at the exact saved sentence using **only** the
  local IndexedDB cache (`synced: false`), proving the offline-first local
  fallback path works independent of Supabase ever being reachable.
- **RLS, anonymous:** an unauthenticated `select * from reading_positions`
  was correctly denied (`42501 permission denied`) even after granting table
  privileges to `authenticated` — anon has zero access, as designed.
- **Magic-link sign-in:** real email sent to a real inbox, real token
  exchanged via `verifyOtp`, session established — `AuthPanel` updated from
  "Sign in" to the signed-in email **reactively, with no page reload**,
  confirming `onAuthStateChange` wiring is correct.
- **RLS, cross-user write:** while authenticated as the real test user,
  attempted to upsert a row with a different (fake) `user_id` — correctly
  rejected: `42501 new row violates row-level security policy`.
- **Position sync push:** `savePosition()` while signed in → local cache
  shows `synced: true` → confirmed the row exists in Supabase via a direct
  authenticated query, with the correct `user_id`.
- **Cross-device reconciliation:** simulated a second device by updating the
  Supabase row directly (bypassing the app) with a newer `updated_at` and a
  different chapter/offset. Calling `loadPosition()` in the original session
  correctly returned the **remote** (newer) value over the stale local one,
  updated the local cache to match, and — reloading the actual Reader page —
  **the UI opened at the "other device"'s chapter and sentence**, the exact
  scenario the spec's verify step describes.
- **Sign out:** reverted the UI to "Sign in" correctly; local library
  continued working unaffected.
- Zero console errors across the entire live-Supabase test session.
- `npm run build` and `npm run lint` both pass clean.

🛑 **Checkpoint 7 reached — awaiting confirmation before Phase 8.**

---

## Phase 8 — Polish, PWA finalization, docs, deploy

**Built:**
- Ran a dedicated accessibility/error-handling audit (subagent, read-only)
  across the whole `src/` tree, then fixed every real finding — see below.
- **PWA verification** (Lighthouse's PWA category no longer exists in the
  installed CLI version — Google removed it upstream — so installability was
  verified manually against the actual criteria): production build served
  via `vite preview`, confirmed a valid `manifest.webmanifest` (name,
  icons 192/512/maskable, `start_url`, `display: standalone`), an **active**
  service worker, and — by directly inspecting the Cache Storage API — a
  complete precache of the app shell (`index.html`, JS, CSS, manifest,
  icons). `Lighthouse --only-categories=accessibility,best-practices`
  against the production build: **100/100 on both**, zero failing audits.
- **Deployment configs added for all three free hosts the spec names:**
  `public/_redirects` (Cloudflare Pages), `vercel.json` (Vercel rewrite
  rule), and `public/404.html` + a decode script in `index.html` (GitHub
  Pages — the standard [spa-github-pages](https://github.com/rafgraph/spa-github-pages)
  redirect trick, since GH Pages has no server-side SPA rewrite support).
  All three verified to land correctly in `dist/` after a build.
- **README rewritten to its final form**: setup, full Supabase setup, a
  deployment section per host (including the GitHub Pages project-page
  caveat — `pathSegmentsToKeep`/`base` path), and a prominent **Known
  limitations** section covering exactly the five points AETHEL_SPEC.md
  calls out (Web Speech voice variability, no background audio, tone
  presets vs. neural TTS, IndexedDB-only book storage, Supabase's 7-day
  pause).
- **Bundle-size polish**: `pdfjs-dist`/`epubjs` are now dynamically imported
  in `UploadDropzone.tsx` (only loaded when a file is actually uploaded)
  instead of sitting in the eagerly-loaded main bundle. `vite.config.ts` now
  emits sourcemaps (`build.sourcemap: true`), which also happened to be the
  one thing keeping Best Practices below 100.

**A real, previously-undetected bug found and fixed — dev-only routes were
never actually tree-shaken out of production.** Since Phase 2/4, `App.tsx`
statically imported `DevParseTest`/`DevTtsTest` at the top of the file and
only gated their `<Route>` JSX behind `import.meta.env.DEV`. Earlier
PROGRESS.md entries (Phase 2, Phase 4) claimed this was tree-shaken out of
`dist/` — that claim was based on `npm run build` succeeding, not on
actually inspecting the output, and it was wrong: a static top-level
`import` pulls a module (and its dependencies) into the bundle graph
regardless of whether the JSX using it is ever reached, so `pdfjs-dist` and
`epubjs` were shipping to every production user via the dev harnesses alone.
This surfaced as a Rollup `INEFFECTIVE_DYNAMIC_IMPORT` warning while doing
the code-splitting work above — the dynamic import in `UploadDropzone.tsx`
couldn't actually move `PdfParser`/`EpubParser` into a separate chunk
because `DevParseTest.tsx` still statically imported them too. **Fixed** by
converting the dev routes to `React.lazy()` calls gated behind
`import.meta.env.DEV` in `App.tsx` — now the `import()` call itself is what's
behind the dead-code-eliminated condition, which Rollup can actually act on.
Verified: main bundle dropped from 1,363 KB to 588 KB (declared-Supabase
build) after this fix, with `PdfParser`/`EpubParser` now in their own
on-demand chunks.

**Accessibility findings fixed (from the audit):**
- Tap-to-define word spans in `Reader.tsx` were mouse-only (no `role`,
  `tabIndex`, or keyboard handler) — the single most significant a11y gap in
  the app, since it made the summary/vocabulary feature entirely
  keyboard-inaccessible. Fixed: each word is now `role="button" tabIndex={0}`
  with an `onKeyDown` handler for Enter/Space that positions the popover from
  the focused element's own bounding box (no pointer coordinates exist for a
  keyboard activation). **Trade-off, noted rather than hidden:** this makes
  every word in the chapter a tab stop, which is a genuinely noisy tab order
  for tab-through navigation — the alternative (leaving it mouse-only) fails
  WCAG operability outright, so this is the correct choice despite the UX
  cost. Verified live: tabbed to a word, pressed Enter, got a real dictionary
  lookup in the popover.
- Missing `focus-visible` rings added across `SleepTimerMenu`, `AuthPanel`
  (trigger, sign out, submit, email input), `SummaryPanel` (mode toggle),
  `VocabPopover` (Retry), `UploadDropzone` (Dismiss), and `Reader`'s
  prev/next-chapter buttons.
- `libraryStore.removeBook()` had no error handling around
  `BookStore.deleteBook()` (an IndexedDB call that can reject), called via a
  floating `void removeBook(id)` in `Library.tsx` with no catch anywhere in
  the chain — a genuine unhandled-promise-rejection risk. Fixed: wrapped in
  try/catch, error surfaced in a dismissable banner in `Library.tsx` (it
  wasn't shown before because the existing error banner was gated on
  `status === 'error'`, which a delete failure never sets).
- `authStore.signOut()` had the same shape of gap around
  `supabase.auth.signOut()`; wrapped in try/catch, error surfaced the same
  way `sendMagicLink` already does.
- Everything else the audit checked (icon-button `aria-label` coverage,
  `UploadDropzone`'s custom keyboard-accessible dropzone, empty/loading/error
  state coverage across every page, `useEffect` cleanup in `Reader`/
  `VocabPopover`/`SleepTimerMenu`) was already correct — the audit explicitly
  called out the app-lifetime `online`/`voiceschanged` listeners in
  `authStore.ts`/`WebSpeechTTSProvider.ts` as deliberate module-singleton
  exceptions, not oversights, which matches their actual design.

**Icons — honesty note:** still the programmatically-generated placeholder
mark from Phase 1 (hand-rolled PNG encoder, amber monogram on dark). No real
design assets were ever provided to build from. They're **functionally
correct** for PWA installability (right sizes, maskable variant, valid
manifest references — verified above) but not real branded artwork; flagging
this explicitly rather than calling them "real icons" when they aren't.

**Deferred:**
- Further bundle splitting (Supabase client, etc.) — the remaining ~588 KB
  main chunk is a reasonable core-app size (192 KB gzipped) and further
  splitting has diminishing returns for a personal-scale app; not chased
  further per "don't over-engineer."
- Actual live deployment — configs are ready and build-verified for all
  three hosts, but pushing to a live public URL is an external, lasting
  action; asking the user rather than assuming.

**Verify:**
- `npm run build` — clean, no errors, sourcemaps now emitted, main bundle
  reduced via dynamic imports.
- `npm run lint` (oxlint) — clean throughout every change in this phase.
- Lighthouse (production build via `vite preview`): **accessibility 100,
  best-practices 100**, zero failing audits.
- PWA installability verified manually (Lighthouse's PWA category is gone
  from the current CLI): valid manifest, active service worker, complete
  app-shell precache confirmed via direct Cache Storage inspection.
- **README followed literally from zero**, not just re-read: cloned the
  actual current working tree into a scratch directory (fresh from the
  latest local state, including this phase's changes) and ran `npm install`
  → `npm run build` with no pre-existing `node_modules` or build artifacts —
  both succeeded cleanly, confirming the documented setup steps are accurate
  and complete. (Bonus finding, not a bug: a build with no `.env` present
  tree-shakes the entire Supabase client out via dead-code elimination on
  the now-constant-`false` `isSupabaseConfigured` check, shipping an even
  smaller bundle for local-only deployments.)
- Live keyboard-navigation re-test after the a11y fixes: tabbed to a word in
  the Reader, activated it with Enter, got a real dictionary popover — the
  exact flow that was broken before this phase.
- Deploy configs (`_redirects`, `vercel.json`, `404.html`) all confirmed
  present in `dist/` after a build.
- Zero console errors across every verification pass in this phase.

🛑 **Checkpoint 8 (final) — awaiting confirmation. See the final summary
below and the message accompanying this checkpoint for deployment status and
any remaining open items.**

---

## Final project summary

All 8 phases of AETHEL_SPEC.md are built and verified. Aethel is a fully
client-side PWA: upload a PDF or EPUB, it's parsed and stored locally
(IndexedDB), read aloud sentence-by-sentence via the Web Speech API with
karaoke-style highlighting, with tap-to-define vocabulary (Free Dictionary
API), on-device extractive chapter summaries (TextRank), four tone presets,
a two-mode sleep timer, and optional Supabase-backed cross-device reading-
position sync via passwordless email sign-in.

**Extensibility seams, as required by Appendix A — all present and
unexercised-but-real:**
- `TTSProvider` interface → `NeuralTTSProvider` stub throws "not implemented
  in v1" with a doc comment describing the future FastAPI + Piper/MeloTTS
  backend it would call. Swapping it in is a one-line change in
  `services/tts/index.ts`.
- `Summarizer` interface → `AbstractiveSummarizer` stub delegates to the
  extractive implementation today; a real backend is the same one-line swap
  in `services/summary/index.ts`.
- All Supabase access lives behind `services/storage/` (`supabaseClient.ts`,
  `PositionSync.ts`) — nothing elsewhere in the app imports `@supabase/
  supabase-js` directly.
- The `reading_positions` schema (`user_id, book_id, char_offset,
  chapter_index, updated_at`) is intentionally platform-neutral so a future
  Flutter app can read/write the same rows.

**What's genuinely verified vs. what isn't:**
- Every phase's checkpoint was tested against the real running app in a
  browser — not just `npm run build` succeeding. Several real bugs were
  found this way and are documented in their phase's section above: a Chrome
  pause/resume hang in Web Speech (Phase 4), a stale sleep-timer countdown
  (Phase 5), a summary text-joining bug (Phase 6), missing Supabase table
  grants (Phase 7), and dev routes leaking into the production bundle
  (Phase 8) — none of these would have been caught by build success alone.
- Supabase auth/sync/RLS were verified against a real project the user
  created, including a genuine cross-device simulation (editing the remote
  row directly, then confirming the app picked it up on reload).
- PDF/EPUB parsing was verified against hand-built sample fixtures (no real
  files were provided) — real-world PDFs with unusual layouts (multi-column,
  scanned/OCR'd) may parse less cleanly; this is an inherent heuristic
  limitation, not a bug, and is called out in the PDF parser's own comments.
- Not independently verified: literal offline network-disconnection testing
  (no network-toggle tool was available in this environment) — offline
  capability was instead verified by directly inspecting the Cache Storage
  API's contents, which is what actually determines offline behavior.
  Deployment to a live public URL has not happened yet (see below).

**Deferred/known limitations** (all covered in README's "Known limitations"
section, and not repeated in full here): Web Speech voice variability, no
background audio on web, tone presets vs. neural TTS, IndexedDB-only book
storage, Supabase's 7-day inactivity pause, plus this phase's own deferred
items (further bundle splitting) and Phase 6's deferred item (optional
bring-your-own-key abstractive summarization, never required by spec).

**Deployment:** build-verified for Cloudflare Pages, Vercel, and GitHub
Pages (configs present, `dist/` output confirmed correct for all three), but
**not yet deployed to a live URL** — that's an external, lasting action
outside a from-scratch build spec, so it's being left to the user's explicit
go-ahead rather than assumed.

*(Update: deployed to Vercel shortly after this checkpoint —
https://aethel-kappa.vercel.app, with Supabase env vars configured so sync
works on the live site too. Verified via `curl` post-deploy: manifest,
service worker, icons, and the SPA fallback rewrite for client-side routes
all confirmed working.)*

---

## Post-deploy bugfix round — player scrubber, tone presets, voice selection

Three issues reported from real use of the live deployed app. Investigated
root cause for each before patching, per explicit request; #2 and #3 turned
out to have different root causes despite looking similar on the surface.

**1. Time slider was "sloppy" — couldn't drag smoothly to a point.**
Root cause: `MiniPlayer`'s scrubber `onChange={(e) => play(Number(e.target.value))}`
fired on *every* value change a `<input type="range">` emits during a drag —
which, for a range input, is continuously as the pointer moves, not just on
release. Each of those calls canceled the in-flight utterance and restarted
speech from the new index, so dragging produced a rapid-fire cancel/restart
per pixel — audibly and visually exactly as "sloppy" as reported. Confirmed
directly: instrumented `speechSynthesis.cancel()` and simulated a 6-step drag
— **6 cancel calls** with the old code.

Fixed in `MiniPlayer.tsx`: the slider's displayed value is now driven by
local `dragIndex` state while a pointer drag is active (tracked via
`onPointerDown`/`onPointerUp`), decoupled from the store's live
`sentenceIndex` so mid-drag playback progress can't fight the thumb
position. The actual seek (`play(index)`, which does the cancel/restart)
only fires once, on `onPointerUp` — except for keyboard interactions (arrow
keys, Home/End) and plain click-to-jump, which never send a `pointerup` tied
to a `pointerdown`-initiated drag and so correctly commit immediately on
their single `change` event, matching normal keyboard-player expectations.
Also added `utils/estimateReadingTime.ts` — a rough word-count-based
"~mm:ss / ~mm:ss" label next to the scrubber, explicitly labeled (via
`title`) as an estimate, since Web Speech has no seek-to-timestamp or
duration API to get a real one from.

**Verified live** (not just re-reading the diff): instrumented
`speechSynthesis.cancel()` again and simulated the same style of multi-step
drag — **0 cancel calls during the drag, exactly 1 on release** — then
confirmed the release position actually took effect (the highlighted
sentence in the Reader matched the released scrubber value).

**2. Tone presets "appeared to do nothing audible."**
Investigated by instrumenting the `SpeechSynthesisUtterance` constructor
itself (a `Proxy` wrapping `window.SpeechSynthesisUtterance`) to log the
actual `rate`/`pitch`/`voice` of every utterance as it's created — ground
truth, not inference from reading the code. Result: **the wiring was already
correct.** Switching tone presets mid-playback correctly applied the new
`rate`/`pitch` to the very next utterance, exactly as designed. The real
problem was magnitude: the original preset deltas (rate 0.85–1.0, pitch
0.95–1.08 — an 8% max pitch spread) were too subtle to perceive as
distinct-sounding presets, compounded by the existing "changes apply on the
next sentence" design meaning a user might give up listening before the
current (possibly long) sentence finished.

Fixed two ways:
- Widened every preset's rate/pitch/pause spread substantially (e.g.
  Dramatic's pitch moved from 1.08 to 0.80 — a clearly-audible lower
  register instead of an 8%-higher one that many engines barely render
  differently at all) — see the updated table and reasoning comment in
  `tonePresets.ts`.
- `playerStore.setTonePreset()` (and `setVoice()`, see #3) now restarts the
  *current* sentence immediately when a preset is chosen while actively
  playing, instead of waiting for the natural sentence boundary. This is
  safe specifically because both are bound to `<select>` dropdowns — one
  discrete change event per user choice, not a continuous drag — unlike the
  speed slider, which deliberately keeps the "next sentence" behavior since
  applying it instantly there would reproduce the exact per-pixel
  cancel/restart stutter just fixed on the scrubber (documented inline in
  `playerStore.ts` so this asymmetry doesn't look accidental later).

**Verified live**, via the same utterance-constructor instrumentation:
switched to Dramatic mid-sentence and measured **0ms** between the change
event and the new utterance's construction, with `rate: 0.85, pitch: 0.8`
on the actual `SpeechSynthesisUtterance` object — both the instant
application and the corrected values confirmed against ground truth, not
assumed from the source.

**3. Voice selection (e.g. "Sylvester") "appeared to do nothing."**
Same investigation method — instrumented the real utterance constructor and
switched voices live. On this environment (Windows/Chrome, SAPI voices
David/Mark/Zira), **voice switching was already wired correctly and worked
immediately**: `voice.name` on the actual utterance matched the selection
every time, at 0ms delay after the fix in #2 was applied (voice selection
gets the same instant-restart treatment, for the same reason it's safe to).

The user's own hypothesis — a stale/mismatched `voiceURI` reference falling
back to default — is a **real, documented class of bug**, but specific to
Safari/WebKit, which isn't available to test in this Windows-only
environment; "Sylvester" itself is a macOS-only system voice, a strong
signal the original report came from macOS. Since I can't reproduce the
exact failure, I hardened `resolveVoice()` against precisely the mechanism
being described, at zero behavioral cost on platforms where it already
worked:
- Re-fetches `speechSynthesis.getVoices()` live on every resolve, instead of
  trusting a cache that's only refreshed by the `voiceschanged` event —
  Safari is known to update its voice list, or reassign `voiceURI` values,
  without firing that event reliably.
- Falls back to matching by voice **name** if the `voiceURI` lookup misses —
  name is a more stable identifier across browsers than `voiceURI`, which
  isn't guaranteed stable across `getVoices()` calls on every engine.

**Verified live** on the available platform: voice switching confirmed via
utterance instrumentation (both a named voice and "Auto" fallback), and
regression-checked that the hardening didn't change resolution behavior on
Windows (same voice picked before and after). **Not independently
verified** on Safari/macOS specifically — flagging this honestly rather than
claiming a fix I couldn't actually observe; if "Sylvester" still doesn't
work after this, that's the next thing to investigate with actual
Safari/macOS access.

**Also touched:** `authStore`/`libraryStore` error-handling and the a11y
fixes from Phase 8 were untouched by this round; regression-checked pause
(genuinely stops, not the Chrome hang from Phase 4) and resume still work
correctly after the `playerStore` changes.

`npm run build` and `npm run lint` both pass clean. Redeployed to
https://aethel-kappa.vercel.app with these fixes.

## Post-deploy polish — scrubber glide animation

Follow-up to the bugfix round above. After the scrubber-stutter fix, the
user reported a smaller, separate cosmetic issue: when playback naturally
advances from one sentence to the next, the scrubber thumb visibly
"teleports" — a discrete jump rather than a smooth glide. Explicitly scoped
as **visual polish only**: keep the underlying position model exactly as-is
(an honest integer sentence index, no fake sub-sentence/time interpolation),
just animate the transition between real positions, and never animate
during an active drag.

**Root cause:** native `<input type="range">` has no CSS-animatable
`value`/thumb position — setting `value` snaps the thumb instantly, there is
no built-in way to transition it. Not a bug, a limitation of the native
control.

**Fix:** a small `useAnimatedScrubberValue` hook in
[MiniPlayer.tsx](src/components/MiniPlayer.tsx) that tweens the *displayed*
slider value toward the store's real `sentenceIndex` over 250ms with an
ease-out-cubic curve, via `requestAnimationFrame`, whenever the index
changes from an unattended advance. It explicitly does **not** animate:
- while `dragging` is true — the displayed value snaps straight to the drag
  position every event, so the thumb tracks the pointer 1:1 with zero lag;
- across a chapter change — jumping from sentence 7 of chapter 2 to
  sentence 0 of chapter 3 isn't a real "advance," so it snaps instead of
  gliding across a meaningless range;
- on any explicit seek (drag release, click, keyboard) — those call the
  hook's `snapTo()` directly the instant they happen, so by the time the
  store's `sentenceIndex` catches up to the same value the effect just
  no-ops (nothing left to animate).

So only the "sentence ended, moved on unattended" case glides — exactly the
teleport this was meant to smooth over — while every user-initiated seek
stays instant.

**Verification:** rebuilt clean (`npm run build`, main bundle 589.95 kB) and
linted clean (`oxlint`, exit 0). Confirmed the animation math directly via
temporary instrumentation on the real hook (removed before commit): logged
`requestAnimationFrame` ticks during live natural sentence transitions and
observed multiple complete, correctly-eased 250ms glides in sequence (e.g.
`t` progressing smoothly 0.054 → 0.114 → 0.176 → … → 1.000, with the
interpolated value climbing smoothly from one sentence index to the next
rather than jumping) — proving the interpolation and the React state
updates driving the controlled `<input value={displayIndex}>` are correct.
DOM-level polling to directly sample fractional slider values was
unreliable in this sandboxed preview tool specifically because backgrounded
browser tabs throttle `requestAnimationFrame`/timers severely (confirmed by
patching to an unthrottled polyfill and by cross-checking with
`document.hidden`/`document.hasFocus()`), not because of an app bug —
documenting this honestly since it's an environmental testing limitation,
not a claim the visual glide was seen pixel-by-pixel in this run.

Re-ran the exact drag-crispness regression test from the round above (6-step
simulated drag with `speechSynthesis.cancel()` instrumented): **0 cancels
during drag, exactly 1 on release** — identical to the pre-glide result,
confirming the new animation introduced no lag or extra cancel/restart
during dragging.

Redeployed to https://aethel-kappa.vercel.app with this fix.
