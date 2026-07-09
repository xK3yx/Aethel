import type { Sentence } from '../../models/Book';
import type { TTSCallbacks, TTSProvider, TTSVoiceOption } from './TTSProvider';

/**
 * Documented stub. AETHEL_SPEC.md is explicit that Aethel v1 has no backend and
 * must stay free to run — the Web Speech API (WebSpeechTTSProvider) is the only
 * real TTS implementation in v1. It cannot produce neural or "emotional" voices;
 * see Phase 5's tone presets, which are rate/pitch/pause parameter presets, not
 * a neural model.
 *
 * This class exists purely so that a real neural voice backend is a single new
 * file + a settings toggle later, not a refactor (AETHEL_SPEC.md Appendix A):
 * it would call a self-hosted FastAPI service running something like Piper or
 * MeloTTS, streaming synthesized audio back instead of using
 * SpeechSynthesisUtterance. Every method throws until that backend exists.
 */
export class NeuralTTSProvider implements TTSProvider {
  private notImplemented(): never {
    throw new Error(
      'NeuralTTSProvider is not implemented in v1. Web Speech (WebSpeechTTSProvider) ' +
        'is the only TTS backend in this build — see AETHEL_SPEC.md Appendix A.',
    );
  }

  setCallbacks(_callbacks: TTSCallbacks): void {
    this.notImplemented();
  }

  loadSentences(_sentences: Sentence[]): void {
    this.notImplemented();
  }

  setPreferredLanguage(_bcp47Prefix: string | undefined): void {
    this.notImplemented();
  }

  speak(_fromSentenceIndex?: number): void {
    this.notImplemented();
  }

  pause(): void {
    this.notImplemented();
  }

  resume(): void {
    this.notImplemented();
  }

  stop(): void {
    this.notImplemented();
  }

  skip(_direction: 1 | -1): void {
    this.notImplemented();
  }

  getVoices(): TTSVoiceOption[] {
    this.notImplemented();
  }

  setRate(_rate: number): void {
    this.notImplemented();
  }

  setPitch(_pitch: number): void {
    this.notImplemented();
  }

  setVoice(_voiceURI: string | undefined): void {
    this.notImplemented();
  }

  setInterSentencePauseMs(_ms: number): void {
    this.notImplemented();
  }
}
