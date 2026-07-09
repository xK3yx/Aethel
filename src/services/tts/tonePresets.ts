// Tone "presets" are rate/pitch/pause parameter bundles, NOT a neural or
// emotional voice model — the Web Speech API cannot produce true emotional
// delivery (AETHEL_SPEC.md constraint #3). Every UI surface that exposes
// these must show TONE_PRESET_DISCLAIMER so this stays honest.

export type TonePresetId = 'neutral' | 'calm' | 'academic' | 'dramatic';

export interface TonePresetConfig {
  id: TonePresetId;
  label: string;
  rate: number;
  pitch: number;
  pauseMs: number;
}

// Deltas here are deliberately large — verified live (instrumented
// SpeechSynthesisUtterance construction, AETHEL_SPEC.md follow-up fix) that
// the original tighter spread (rate 0.85–1.0, pitch 0.95–1.08) was wired
// correctly but too subtle to perceive as different presets in practice.
// pitch is clamped to [0, 2] by the Web Speech spec (1 = normal); these stay
// well inside that range so no engine clamps/distorts them.
export const TONE_PRESETS: Record<TonePresetId, TonePresetConfig> = {
  neutral: { id: 'neutral', label: 'Neutral', rate: 1, pitch: 1, pauseMs: 150 },
  calm: { id: 'calm', label: 'Calm', rate: 0.8, pitch: 0.88, pauseMs: 550 },
  academic: { id: 'academic', label: 'Academic', rate: 0.92, pitch: 0.98, pauseMs: 350 },
  dramatic: { id: 'dramatic', label: 'Dramatic', rate: 0.85, pitch: 0.8, pauseMs: 700 },
};

export const TONE_PRESET_ORDER: TonePresetId[] = ['neutral', 'calm', 'academic', 'dramatic'];

export const TONE_PRESET_DISCLAIMER =
  "Parameter presets (speed, pitch, pause length) — not neural or emotional voice synthesis.";
