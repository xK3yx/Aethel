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

export const TONE_PRESETS: Record<TonePresetId, TonePresetConfig> = {
  neutral: { id: 'neutral', label: 'Neutral', rate: 1, pitch: 1, pauseMs: 150 },
  calm: { id: 'calm', label: 'Calm', rate: 0.85, pitch: 0.95, pauseMs: 450 },
  academic: { id: 'academic', label: 'Academic', rate: 0.95, pitch: 1, pauseMs: 300 },
  dramatic: { id: 'dramatic', label: 'Dramatic', rate: 0.9, pitch: 1.08, pauseMs: 600 },
};

export const TONE_PRESET_ORDER: TonePresetId[] = ['neutral', 'calm', 'academic', 'dramatic'];

export const TONE_PRESET_DISCLAIMER =
  "Parameter presets (speed, pitch, pause length) — not neural or emotional voice synthesis.";
