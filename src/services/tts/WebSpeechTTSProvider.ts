import type { Sentence } from '../../models/Book';
import type { TTSCallbacks, TTSProvider, TTSVoiceOption } from './TTSProvider';

// Web Speech API implementation. Handles three well-known browser quirks
// (AETHEL_SPEC.md Phase 4):
//
// 1. Async voice loading — speechSynthesis.getVoices() often returns [] on
//    first call; the real list arrives later via the 'voiceschanged' event
//    (confirmed in this environment: 0 voices immediately, 3 after the event).
//    We read both and never assume voices are ready synchronously.
//
// 2. Voice variability — voices are enumerated and exposed for selection,
//    never hardcoded by name. Default pick prefers a voice whose lang matches
//    the book's detected language; falls back to the engine's marked default,
//    then whatever's first.
//
// 3. Long-utterance cutoff (Chrome kills utterances at ~15s) — we NEVER speak
//    more than one sentence per SpeechSynthesisUtterance. Sentences are
//    queued and chained via onend, one at a time.
//
//    Deliberately NOT pre-queuing multiple utterances into the browser's own
//    native speech queue (a "double-buffered" look-ahead), even though that
//    would smooth the inter-sentence gap slightly. Two reasons: (a) Chrome has
//    long-standing bugs where pause()/resume() on a multi-utterance native
//    queue drops or misfires events, and pause/resume reliability matters more
//    here than shaving ~100ms of gap; (b) it would make "rate/pitch/voice
//    changes take effect on the next sentence" (an explicit spec requirement)
//    slippery, since an already-queued utterance has already captured the old
//    settings. Instead, the "look-ahead" is that the next utterance's data
//    (just an array index) is already known and its construction is the only
//    work done inside onend, so the gap is as small as the browser allows.
//
//    A monotonically increasing `generation` token guards against stale
//    events: cancel() (called by stop()/skip()/speak()) fires onend/onerror
//    asynchronously on the utterance being replaced, and without this guard
//    that stale event would incorrectly advance/report against the new
//    playback state.
//
// 4. pause()/resume() reliability — empirically reproduced (Chrome on Windows,
//    via the Windows SAPI voices) a well-known bug: after calling the native
//    speechSynthesis.pause() then .resume(), the engine gets stuck reporting
//    `speaking: true` forever and never fires another 'onend', silently
//    hanging playback mid-chapter. Given pause/resume working correctly is an
//    explicit spec requirement, we don't use the native pause()/resume() at
//    all — pause() instead remembers the current sentence index and cancels
//    (the same reliable primitive stop()/skip() already use), and resume()
//    just re-speaks from that remembered index. Trade-off: resuming restarts
//    the current sentence from its beginning rather than mid-word, which is a
//    minor, barely-noticeable UX cost for sentence-length utterances in
//    exchange for pause/resume actually working.
//
// 5. Voice-list staleness/instability — some browsers (notably Safari/WebKit)
//    can update their available voices, or reuse voiceURI values
//    inconsistently across getVoices() calls, without firing 'voiceschanged'
//    reliably. resolveVoice() re-fetches getVoices() live on every call
//    (cheap, synchronous) rather than trusting a cache that's only refreshed
//    by that event, and falls back to matching by voice *name* if the
//    voiceURI lookup misses — the name is the more stable identifier across
//    browsers even where voiceURI isn't.
//
// setInterSentencePauseMs() inserts a plain setTimeout delay between sentences
// (guarded by the same generation token as everything else) — this is how
// Phase 5's tone presets approximate delivery pacing without a neural model.
export class WebSpeechTTSProvider implements TTSProvider {
  private synth = window.speechSynthesis;
  private sentences: Sentence[] = [];
  private currentIndex = -1;
  private pausedIndex: number | null = null;
  private generation = 0;

  private rate = 1;
  private pitch = 1;
  private interSentencePauseMs = 0;
  private voiceURI: string | undefined;
  private preferredLangPrefix: string | undefined;

  private voicesCache: SpeechSynthesisVoice[] = [];
  private callbacks: TTSCallbacks = {};

  constructor() {
    this.refreshVoices();
    if (typeof this.synth.addEventListener === 'function') {
      this.synth.addEventListener('voiceschanged', () => this.refreshVoices());
    }
  }

  private refreshVoices(): void {
    this.voicesCache = this.synth.getVoices();
    this.callbacks.onVoicesChanged?.(this.getVoices());
  }

  setCallbacks(callbacks: TTSCallbacks): void {
    this.callbacks = callbacks;
  }

  loadSentences(sentences: Sentence[]): void {
    this.stop();
    this.sentences = sentences;
  }

  setPreferredLanguage(bcp47Prefix: string | undefined): void {
    this.preferredLangPrefix = bcp47Prefix;
  }

  getVoices(): TTSVoiceOption[] {
    return this.voicesCache.map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
      isDefault: v.default,
    }));
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  setPitch(pitch: number): void {
    this.pitch = pitch;
  }

  setVoice(voiceURI: string | undefined): void {
    this.voiceURI = voiceURI;
  }

  setInterSentencePauseMs(ms: number): void {
    this.interSentencePauseMs = Math.max(0, ms);
  }

  private resolveVoice(): SpeechSynthesisVoice | undefined {
    // Re-fetch live rather than trust `this.voicesCache` (only refreshed on
    // 'voiceschanged') — some browsers (notably Safari/WebKit) are known to
    // update their voice list, or reassign voiceURI values, without firing
    // that event reliably. A stale cache here would make voice selection
    // silently fall through to the default, which is exactly the failure
    // mode reported live: selecting a voice appearing to do nothing.
    const liveVoices = this.synth.getVoices();
    if (liveVoices.length > 0) this.voicesCache = liveVoices;

    if (this.voiceURI) {
      // Primary match: voiceURI. Fallback: name (voiceURI is not always a
      // stable identifier across getVoices() calls on every browser, but the
      // human-readable name reliably is) — see class comment for why both.
      const byUri = this.voicesCache.find((v) => v.voiceURI === this.voiceURI);
      if (byUri) return byUri;
      const byName = this.voicesCache.find((v) => v.name === this.voiceURI);
      if (byName) return byName;
    }
    if (this.preferredLangPrefix) {
      const match = this.voicesCache.find((v) =>
        v.lang.toLowerCase().startsWith(this.preferredLangPrefix!.toLowerCase()),
      );
      if (match) return match;
    }
    return this.voicesCache.find((v) => v.default) ?? this.voicesCache[0];
  }

  speak(fromSentenceIndex = 0): void {
    if (fromSentenceIndex < 0 || fromSentenceIndex >= this.sentences.length) return;
    this.pausedIndex = null;
    const token = ++this.generation;
    this.synth.cancel();
    this.speakSentence(fromSentenceIndex, token);
  }

  private speakSentence(index: number, token: number): void {
    const sentence = this.sentences[index];
    if (!sentence) return;

    const utterance = new SpeechSynthesisUtterance(sentence.text);
    utterance.rate = this.rate;
    utterance.pitch = this.pitch;
    const voice = this.resolveVoice();
    if (voice) utterance.voice = voice;

    utterance.onstart = () => {
      if (token !== this.generation) return;
      this.currentIndex = index;
      this.callbacks.onSentenceStart?.({ index, sentence });
    };

    utterance.onend = () => {
      if (token !== this.generation) return; // superseded by a newer stop/skip/speak call
      this.callbacks.onSentenceEnd?.({ index, sentence });
      const next = index + 1;
      if (next >= this.sentences.length) {
        this.callbacks.onChapterEnd?.();
        return;
      }
      if (this.interSentencePauseMs > 0) {
        setTimeout(() => {
          if (token !== this.generation) return; // stop/skip/speak happened during the pause
          this.speakSentence(next, token);
        }, this.interSentencePauseMs);
      } else {
        this.speakSentence(next, token);
      }
    };

    utterance.onerror = (event) => {
      if (token !== this.generation) return; // expected: our own cancel() superseded this utterance
      if (event.error === 'interrupted' || event.error === 'canceled') return;
      this.callbacks.onError?.(event.error);
    };

    this.synth.speak(utterance);
  }

  pause(): void {
    if (this.currentIndex < 0 || this.pausedIndex !== null) return;
    this.pausedIndex = this.currentIndex;
    this.generation++; // invalidate the in-flight utterance's callbacks — see class comment (4)
    this.synth.cancel();
  }

  resume(): void {
    if (this.pausedIndex === null) return;
    const index = this.pausedIndex;
    this.pausedIndex = null;
    this.speak(index);
  }

  stop(): void {
    this.generation++; // invalidate any in-flight utterance callbacks
    this.synth.cancel();
    this.currentIndex = -1;
    this.pausedIndex = null;
  }

  skip(direction: 1 | -1): void {
    if (this.currentIndex < 0) return;
    const target = this.currentIndex + direction;
    if (target < 0 || target >= this.sentences.length) return;
    this.speak(target);
  }
}
