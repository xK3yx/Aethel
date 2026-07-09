import { create } from 'zustand';
import type { Chapter, Sentence } from '../models/Book';
import { getTTSProvider } from '../services/tts';
import type { TTSVoiceOption } from '../services/tts/TTSProvider';
import { TONE_PRESETS, type TonePresetId } from '../services/tts/tonePresets';
import { useSleepTimerStore } from './sleepTimerStore';

interface PlayerState {
  bookId: string | null;
  bookTitle: string;
  /** Full chapter list of the currently loaded book — needed so chapter-end can auto-advance regardless of which page is mounted (mini-player persists across navigation). */
  chapters: Chapter[];
  chapterIndex: number;
  /** Flattened sentences of the current chapter, in the same order TTS speaks them. */
  sentences: Sentence[];
  /** -1 = nothing has started playing in the currently loaded chapter yet. */
  sentenceIndex: number;
  isPlaying: boolean;
  isPaused: boolean;
  rate: number;
  pitch: number;
  tonePreset: TonePresetId;
  voiceURI: string | undefined;
  voices: TTSVoiceOption[];
  error: string | null;

  loadBook: (params: {
    bookId: string;
    bookTitle: string;
    chapters: Chapter[];
    preferredLang?: string;
    startChapterIndex?: number;
    /** Positions the resume marker (Phase 7) without auto-playing — press Play to continue from here. */
    startSentenceIndex?: number;
  }) => void;
  goToChapter: (chapterIndex: number, autoPlay?: boolean) => void;
  play: (fromSentenceIndex?: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  skip: (direction: 1 | -1) => void;
  setRate: (rate: number) => void;
  setPitch: (pitch: number) => void;
  setVoice: (voiceURI: string | undefined) => void;
  setTonePreset: (preset: TonePresetId) => void;
}

const tts = getTTSProvider();
const DEFAULT_PRESET = TONE_PRESETS.neutral;

export const usePlayerStore = create<PlayerState>()((set, get) => {
  tts.setInterSentencePauseMs(DEFAULT_PRESET.pauseMs);

  function restartCurrentSentenceIfPlaying(): void {
    const { isPlaying, isPaused, sentenceIndex } = get();
    if (isPlaying && !isPaused && sentenceIndex >= 0) {
      tts.speak(sentenceIndex);
    }
  }

  tts.setCallbacks({
    onSentenceStart: ({ index }) => set({ sentenceIndex: index, isPlaying: true, isPaused: false }),
    onSentenceEnd: () => {},
    onChapterEnd: () => {
      set({ isPlaying: false, isPaused: false });

      const sleep = useSleepTimerStore.getState();
      if (sleep.mode === 'chapterEnd') {
        sleep.cancel();
        return;
      }

      const { chapterIndex, chapters } = get();
      const nextIndex = chapterIndex + 1;
      if (nextIndex < chapters.length) {
        get().goToChapter(nextIndex, true);
      }
    },
    onError: (message) => set({ error: message, isPlaying: false, isPaused: false }),
    onVoicesChanged: (voices) => set({ voices }),
  });

  return {
    bookId: null,
    bookTitle: '',
    chapters: [],
    chapterIndex: 0,
    sentences: [],
    sentenceIndex: -1,
    isPlaying: false,
    isPaused: false,
    rate: DEFAULT_PRESET.rate,
    pitch: DEFAULT_PRESET.pitch,
    tonePreset: DEFAULT_PRESET.id,
    voiceURI: undefined,
    voices: tts.getVoices(),
    error: null,

    loadBook: ({
      bookId,
      bookTitle,
      chapters,
      preferredLang,
      startChapterIndex = 0,
      startSentenceIndex,
    }) => {
      tts.stop();
      tts.setPreferredLanguage(preferredLang);
      set({ bookId, bookTitle, chapters, error: null });
      get().goToChapter(startChapterIndex, false);
      if (startSentenceIndex !== undefined && startSentenceIndex >= 0) {
        set({ sentenceIndex: startSentenceIndex });
      }
    },

    goToChapter: (chapterIndex, autoPlay = false) => {
      const chapter = get().chapters[chapterIndex];
      if (!chapter) return;
      const sentences = chapter.paragraphs.flatMap((p) => p.sentences);
      tts.loadSentences(sentences);
      set({
        chapterIndex,
        sentences,
        sentenceIndex: -1,
        isPlaying: false,
        isPaused: false,
        error: null,
      });
      if (autoPlay) tts.speak(0);
    },

    play: (fromSentenceIndex) => {
      const start = fromSentenceIndex ?? Math.max(get().sentenceIndex, 0);
      set({ error: null });
      tts.speak(start);
    },

    pause: () => {
      tts.pause();
      set({ isPaused: true });
    },

    resume: () => {
      tts.resume();
      set({ isPaused: false });
    },

    stop: () => {
      tts.stop();
      set({ isPlaying: false, isPaused: false, sentenceIndex: -1 });
    },

    skip: (direction) => {
      tts.skip(direction);
    },

    setRate: (rate) => {
      // Bound to a continuously-dragged slider (MiniPlayer's speed control),
      // which fires this on every pixel of drag — deliberately does NOT
      // restart the current sentence (that would reproduce the exact
      // cancel/restart-per-pixel stutter fixed on the position scrubber).
      // Takes effect on the next sentence, per the Web Speech constraint
      // documented in WebSpeechTTSProvider.
      tts.setRate(rate);
      set({ rate });
    },

    setPitch: (pitch) => {
      tts.setPitch(pitch);
      set({ pitch });
    },

    setVoice: (voiceURI) => {
      // Unlike setRate, this is bound to a <select> — one discrete choice per
      // change event, not a drag — so restarting the current sentence here
      // is safe and gives immediate audible confirmation the change took,
      // rather than making the user wait out however much of the current
      // sentence remains.
      tts.setVoice(voiceURI);
      set({ voiceURI });
      restartCurrentSentenceIfPlaying();
    },

    setTonePreset: (preset) => {
      const config = TONE_PRESETS[preset];
      tts.setRate(config.rate);
      tts.setPitch(config.pitch);
      tts.setInterSentencePauseMs(config.pauseMs);
      set({ tonePreset: preset, rate: config.rate, pitch: config.pitch });
      restartCurrentSentenceIfPlaying();
    },
  };
});
