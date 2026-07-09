import type { TTSProvider } from './TTSProvider';
import { WebSpeechTTSProvider } from './WebSpeechTTSProvider';

// Single seam for swapping in NeuralTTSProvider later behind a settings
// toggle (AETHEL_SPEC.md Appendix A) — everything else in the app depends on
// the TTSProvider interface, never on WebSpeechTTSProvider directly.
let instance: TTSProvider | null = null;

export function getTTSProvider(): TTSProvider {
  if (!instance) {
    instance = new WebSpeechTTSProvider();
  }
  return instance;
}
