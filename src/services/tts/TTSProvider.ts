import type { Sentence } from '../../models/Book';

export interface TTSVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  isDefault: boolean;
}

export interface TTSSentenceEvent {
  index: number;
  sentence: Sentence;
}

export interface TTSCallbacks {
  onSentenceStart?: (event: TTSSentenceEvent) => void;
  onSentenceEnd?: (event: TTSSentenceEvent) => void;
  /** Fires once the last loaded sentence finishes naturally (not on stop()/skip()). */
  onChapterEnd?: () => void;
  onError?: (message: string) => void;
  /** Fires whenever the available voice list changes (e.g. async OS voice load). */
  onVoicesChanged?: (voices: TTSVoiceOption[]) => void;
}

/**
 * All TTS playback goes through this interface (AETHEL_SPEC.md Appendix A) so a
 * future NeuralTTSProvider is a single-file drop-in behind a settings toggle —
 * see services/tts/index.ts.
 */
export interface TTSProvider {
  setCallbacks(callbacks: TTSCallbacks): void;
  /** Replaces the sentence queue (typically one chapter's worth) and stops any current playback. */
  loadSentences(sentences: Sentence[]): void;
  /** Best-effort hint for default voice selection — a BCP-47 prefix like "en", from the book's detected language. */
  setPreferredLanguage(bcp47Prefix: string | undefined): void;
  speak(fromSentenceIndex?: number): void;
  pause(): void;
  resume(): void;
  stop(): void;
  skip(direction: 1 | -1): void;
  getVoices(): TTSVoiceOption[];
  setRate(rate: number): void;
  setPitch(pitch: number): void;
  /** undefined restores automatic (language-preferred/default) voice selection. */
  setVoice(voiceURI: string | undefined): void;
  /** Silence inserted between sentences — how Phase 5's tone presets approximate delivery pacing. */
  setInterSentencePauseMs(ms: number): void;
}
