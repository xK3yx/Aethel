# Aethel — Claude Code Build Specification (Web PWA, v1)

> **How to use this file.** Place it at the root of an empty project folder as `AETHEL_SPEC.md`. Open Claude Code in that folder and say:
> *"Read AETHEL_SPEC.md and build the project. Work through the phases in order. Stop at every checkpoint marked 🛑 and wait for my confirmation before continuing."*
>
> This is an execution spec, not a chat prompt. Follow it phase by phase. Do not skip ahead. Run the verification step at the end of each phase and report results before moving on.

---

## 0. Role and operating rules

You are building **Aethel**, a fully client-side Progressive Web App: a personal digital library where a user uploads PDF/EPUB books and has them read aloud, with chapter summaries, tap-to-define vocabulary, tone presets, a sleep timer, and cross-device reading-position sync.

**Operating rules for this build:**
- Work in **phases**. After each phase, run its verification and **report what passed/failed**. Do not proceed past a 🛑 checkpoint without my explicit go-ahead.
- Keep a running `PROGRESS.md` in the repo root. After each phase, append: what you built, key decisions, anything deferred, and any deviation from this spec (with reason).
- When you hit a genuinely ambiguous choice not covered here, make the **most standard, least surprising** decision, note it in `PROGRESS.md`, and keep moving — don't stall.
- Use **current stable versions** of all dependencies (resolve at `npm install` time). Do not pin outdated versions from memory. If a library's API differs from what this spec assumes, adapt and note it.
- **Never introduce anything that costs money or bills by default.** If a feature can't be done free, implement the free approximation and leave a clearly-commented seam.
- Write **TypeScript throughout**, typed properly. No `any` unless truly unavoidable (comment why).
- Commit to git after each phase with a clear message.

## 1. Non-negotiable constraints

1. **100% free** to build, deploy, and run at baseline. Only external service is **Supabase free tier** (auth + one tiny sync table).
2. **Fully client-side.** No backend server in v1. Everything runs in the browser.
3. **Honesty in code and UI.** The Web Speech API cannot do neural/emotional voices. "Emotional tone" is implemented as rate/pitch/pause **presets** and must be labeled as such in comments and any relevant tooltip. Do not invent an emotion parameter or a neural model.
4. Books live **on the device** (IndexedDB). Only reading *position* syncs to Supabase.

## 2. Tech stack (use exactly these; resolve latest stable versions)

- **React + Vite + TypeScript** (scaffold with the react-ts template)
- **Tailwind CSS** — dark-first, Material 3-inspired, typography-led
- **Zustand** — state management
- **pdfjs-dist** — PDF text extraction (use the worker; wire the worker URL correctly for Vite)
- **epubjs** — EPUB parsing
- **idb** — IndexedDB wrapper for local book storage
- **@supabase/supabase-js** — auth (email magic-link) + position sync
- **Free Dictionary API** — `https://api.dictionaryapi.dev/api/v2/entries/en/{word}` (no key)
- **vite-plugin-pwa** — manifest + service worker (installable, offline app shell)
- No backend, no Cloudinary/Uploadcare, no neural-TTS service in v1.

## 3. Target architecture

```
src/
  main.tsx, App.tsx
  models/            # Book, Chapter, Paragraph, Sentence, ReadingPosition types
  services/
    tts/
      TTSProvider.ts            # interface: speak/pause/resume/stop/getVoices/skip
      WebSpeechTTSProvider.ts   # the real v1 implementation
      NeuralTTSProvider.ts      # documented stub — throws "not implemented in v1"
    summary/
      Summarizer.ts             # interface: summarize(text) -> string[]
      ExtractiveSummarizer.ts   # default: TextRank/TF-IDF, on-device, free
      AbstractiveSummarizer.ts  # stub for future free-tier LLM; never required
    parsing/
      PdfParser.ts
      EpubParser.ts
      headerFooterHeuristics.ts  # shared line-stripping logic
      sentenceSegmenter.ts       # text -> sentences with char offsets
    storage/
      BookStore.ts              # IndexedDB via idb
      PositionSync.ts           # Supabase upsert/read + offline queue
    dictionary/
      Dictionary.ts             # Free Dictionary API + local cache
  store/               # Zustand stores (library, player, settings)
  components/          # UI components
  pages/               # Library, Reader
  theme/               # tokens, dark/light
  pwa/                 # manifest, icons
```

All TTS access goes through `TTSProvider`; all summarization through `Summarizer`; all persistence through `services/storage/`. Swapping in a neural provider or abstractive backend later must be a **single new file + a settings toggle**, no refactor.

---

## PHASE 1 — Scaffold, theme, PWA shell

**Build:**
- Scaffold Vite React-TS project. Install all Phase-relevant deps. Configure Tailwind.
- Set up the dark-first theme: one accent color, greyscale otherwise; respect `prefers-color-scheme` with a manual toggle. Define design tokens (colors, type scale, spacing) in `theme/`.
- Configure `vite-plugin-pwa`: web app manifest (name "Aethel", short_name, theme/background colors, standalone display), placeholder icons (192/512), service worker caching the app shell.
- App skeleton: routing (Library `/`, Reader `/read/:bookId`), a top-level layout with a slot for the persistent mini-player (empty for now).
- Create `PROGRESS.md`.

**Verify:** `npm run build` succeeds; `npm run dev` serves; app loads in dark mode; the PWA manifest is detected (installable); routes render placeholder pages.

🛑 **Checkpoint 1** — report build output, confirm it runs, then wait.

---

## PHASE 2 — Data model + parsing (PDF & EPUB)

**Build:**
- Define `models/`: `Book { id, title, author?, language?, chapters }`, `Chapter { title, paragraphs }`, `Paragraph { sentences }`, `Sentence { text, startOffset, endOffset }`. Offsets are book-global character positions (needed for highlighting + resume).
- `sentenceSegmenter.ts`: split paragraph text into sentences, assigning global char offsets. Handle abbreviations reasonably; don't over-engineer.
- `headerFooterHeuristics.ts`: given per-page line arrays, drop lines that (a) repeat normalized on **>60% of pages**, or (b) match page-number patterns (`^\s*\d+\s*$`, `^Page\s+\d+`, roman-numeral-only lines). Comment clearly as heuristics.
- `PdfParser.ts`: use pdfjs-dist to extract text per page, apply header/footer stripping, then segment into the `Book` model. **Wire the pdf worker correctly for Vite** (import worker URL via `?url` or the documented Vite pattern). PDFs have no reliable chapter structure — derive chapters from large font-size jumps or heading heuristics if feasible; otherwise fall back to one chapter per N pages and note this.
- `EpubParser.ts`: use epubjs; EPUB carries real chapter structure via spine/TOC — use it. Extract each spine item's text, segment, preserve chapter titles.
- Detect book language (lightweight heuristic or small lib) and store on the `Book`.

**Verify:** Write a tiny dev-only test harness (a hidden route or a script) that parses one sample PDF and one sample EPUB and logs chapter count, paragraph/sentence counts, and confirms offsets are monotonic. Report the numbers. (I will provide sample files, or generate a trivial sample PDF for testing.)

🛑 **Checkpoint 2** — show parse results for both formats, then wait.

---

## PHASE 3 — Local storage + library UI

**Build:**
- `BookStore.ts` (idb): store the parsed `Book` **and** the original uploaded file blob, keyed by book id. CRUD: add, list, get, delete.
- Upload flow: drag-drop + file picker accepting `.pdf`/`.epub`; on upload, parse → store → appear in library. Show parse progress and handle parse errors gracefully.
- Library page: responsive cover grid. Generate a simple typographic cover (title + author on a colored card) when no cover image exists. Prominent upload affordance when empty. Each book: open, delete, show progress (from synced position later).
- Zustand `libraryStore` for book list state.

**Verify:** Upload persists across reload (IndexedDB); delete works; grid is responsive; errors on a corrupt file are handled without crashing.

🛑 **Checkpoint 3** — demo upload/persist/delete, then wait.

---

## PHASE 4 — TTS engine (the careful part)

**Build `WebSpeechTTSProvider.ts` handling ALL of these known Web Speech issues:**
- **Async voice loading:** call `getVoices()` and also subscribe to `voiceschanged`; never assume voices are ready on first render.
- **Voice variability across browser/OS:** enumerate available voices; expose them for selection; pick a sensible default (prefer one matching the book's language). Never hardcode a voice name.
- **Long-utterance breakage (Chrome cuts off ~15s):** **never** speak a whole chapter in one utterance. Feed **one sentence per `SpeechSynthesisUtterance`**, maintain a queue, and advance on `onend`. Keep a small look-ahead. This also drives highlighting and "stop at chapter end."
- Implement the `TTSProvider` interface: `speak(fromSentenceIndex)`, `pause()`, `resume()`, `stop()`, `skip(±1 sentence)`, `getVoices()`, plus `onSentenceStart`/`onSentenceEnd` callbacks exposing the current sentence (for highlighting).
- Player controls in a Zustand `playerStore`: playing state, current book/chapter/sentence, rate, pitch, voice.
- Create `NeuralTTSProvider.ts` as a documented stub implementing the same interface, throwing "not implemented in v1", with a comment explaining it would later call a FastAPI + Piper/MeloTTS backend.

**Verify:** Load a parsed book, press play, hear sequential sentences without cut-off on a long chapter; pause/resume/skip work; changing rate/pitch/voice takes effect on the next sentence.

🛑 **Checkpoint 4** — confirm continuous playback works (especially no mid-chapter cut-off), then wait.

---

## PHASE 5 — Reader view, highlighting, mini-player, tone presets, sleep timer

**Build:**
- **Reader page:** large readable typography; render the current chapter; **highlight the currently-spoken sentence** (karaoke-style) using the `onSentenceStart` callback + sentence offsets. Auto-scroll to keep it in view.
- **Tap-to-define:** clicking any word opens a vocabulary popover (wired in Phase 6).
- **Persistent mini-player** docked bottom, present across Library and Reader: play/pause, title, sentence scrubber, speed control, tone-preset selector, sleep-timer button, voice picker.
- **Tone presets** (Calm / Academic / Dramatic / Neutral): each maps to concrete rate/pitch values + inter-sentence pause length. Add a tooltip: these are parameter presets, not neural emotion. Implement pause via a short delay between queued utterances.
- **Sleep timer:** "stop after N minutes" (a timer calling `pause()`) and "stop at chapter end" (a flag checked at chapter boundary, not a wall clock). Configurable.

**Verify:** Highlight tracks speech accurately; auto-scroll works; tone presets audibly change delivery; both sleep-timer modes stop playback correctly; mini-player persists across navigation.

🛑 **Checkpoint 5** — demo the full listening experience, then wait.

---

## PHASE 6 — Vocabulary + summaries

**Build:**
- `Dictionary.ts`: fetch from Free Dictionary API; show definition, phonetics, and (if present) play the pronunciation audio. **Cache results in IndexedDB** so repeat lookups are instant/offline. Handle "word not found" gracefully. Wire the tap-to-define popover from Phase 5.
- `ExtractiveSummarizer.ts` (**default**): on-device TextRank or TF-IDF sentence ranking producing ~3 sentences for a chapter. Free, offline, instant, zero tokens. Show in a collapsible "Summary" panel in the Reader, generated before/at playback start.
- `AbstractiveSummarizer.ts` (**optional stub**): implements the same `Summarizer` interface behind a settings toggle; in v1 it may return extractive output with a "abstractive mode coming soon" note, or optionally call a free-tier LLM **only if** the user supplies their own key. Never required, never bills by default.

**Verify:** Tap a word → correct definition + audio; cached on second tap; extractive summary produces a coherent ~3-sentence result on a real chapter; toggle to abstractive doesn't break anything.

🛑 **Checkpoint 6** — demo vocabulary + summaries, then wait.

---

## PHASE 7 — Supabase auth + position sync

**Build:**
- Integrate `@supabase/supabase-js`. **Email magic-link** auth (simplest free flow). Auth UI: sign in / sign out; app works read-only-ish when signed out (local library still functions; only sync requires auth).
- **Table `reading_positions`**: `{ user_id uuid, book_id text, char_offset int, chapter_index int, updated_at timestamptz, primary key (user_id, book_id) }`. Provide the **SQL migration** and a **row-level-security policy** so a user can only read/write their own rows. Put the SQL in `supabase/schema.sql` and document it in the README.
- `PositionSync.ts`: upsert position on pause/navigation/chapter change; read on book open to resume exactly. **Offline-first:** write locally first, queue, sync when online. Reconcile by `updated_at` (last-write-wins is fine for v1; comment it).
- Config: Supabase URL + anon key via `.env` (`.env.example` committed, real `.env` gitignored). Never hardcode keys.
- Comment near the sync code: **free Supabase projects pause after ~7 days of inactivity** and must be manually resumed from the dashboard.

**Verify:** Sign in via magic link; read a book, close, reopen → resumes at the right spot; open the same account in another browser → position carried over; RLS blocks access to another user's rows.

🛑 **Checkpoint 7** — demo cross-session/cross-device resume, then wait.

---

## PHASE 8 — Polish, PWA finalization, docs, deploy

**Build:**
- Finalize PWA: real icons, offline app shell verified, install prompt works.
- Accessibility pass: keyboard nav, focus states, ARIA on controls, respects reduced-motion.
- Empty/loading/error states everywhere; no unhandled promise rejections.
- **`README.md`** with: what Aethel is; exact free setup (clone, `npm install`, Supabase project creation, running `supabase/schema.sql`, `.env` setup, `npm run dev`); **free deployment steps** for a static SPA (Cloudflare Pages / GitHub Pages / Vercel free tier, including SPA fallback routing); and a prominent **"Known limitations"** section covering:
  - Web Speech voices vary by browser/OS and quality is device-dependent.
  - **No true background audio on web** — a backgrounded/locked tab suspends playback (this is why a future Flutter app exists).
  - Neural/emotional TTS is out of scope for v1; tone presets are parameter-based approximations.
  - Books are stored in the browser (IndexedDB) — clearing browser data wipes the local library; only reading position syncs.
  - Free Supabase projects pause after ~7 days idle.
- Final `PROGRESS.md` summary.

**Verify:** Clean `npm run build`; Lighthouse PWA check passes installability; README steps followed from scratch produce a working app; deploy target builds.

🛑 **Checkpoint 8 (final)** — report final state, deployment URL if deployed, and any deferred items.

---

## Appendix A — Extensibility seams (must exist at the end)
- `TTSProvider` interface makes a `NeuralTTSProvider` (future FastAPI + Piper/MeloTTS) a single-file drop-in.
- `Summarizer` interface makes a real abstractive backend a single-file drop-in.
- All Supabase access is behind `services/storage/` so a future backend could replace it without touching UI.
- A future **Flutter mobile app** will reuse the *same* Supabase project and `reading_positions` schema — do not design the schema in a web-only way.

## Appendix B — What NOT to do
- Do not add a backend server in v1.
- Do not add any paid API, paid hosting, or cloud file storage.
- Do not speak whole chapters in one utterance (it breaks in Chrome).
- Do not hardcode voice names or assume voices are loaded synchronously.
- Do not claim neural/emotional TTS anywhere in UI or comments.
- Do not commit real Supabase keys.
