import { useRef, useState } from 'react';
import { usePlayerStore } from '../store/playerStore';
import {
  TONE_PRESETS,
  TONE_PRESET_ORDER,
  TONE_PRESET_DISCLAIMER,
  type TonePresetId,
} from '../services/tts/tonePresets';
import { SleepTimerMenu } from './SleepTimerMenu';
import { estimateSecondsUpTo, formatEstimatedDuration } from '../utils/estimateReadingTime';

// Persistent mini-player docked bottom, present across Library and Reader —
// it reads from the global playerStore/TTS singleton, so it keeps controlling
// playback regardless of which route is mounted.
export function MiniPlayer() {
  const {
    bookId,
    bookTitle,
    sentences,
    sentenceIndex,
    isPlaying,
    isPaused,
    rate,
    tonePreset,
    voiceURI,
    voices,
    play,
    pause,
    resume,
    skip,
    setRate,
    setVoice,
    setTonePreset,
  } = usePlayerStore();

  // The scrubber operates on sentence *index*, not wall-clock time — Web
  // Speech has no seek-to-timestamp API, so "time" here is a rough estimate,
  // not ground truth (see utils/estimateReadingTime.ts). `dragIndex` is the
  // in-progress drag position; while dragging, this — not the store's live
  // `sentenceIndex` — drives what the slider shows, so playback advancing
  // mid-drag can't fight the user's thumb position. Committing (actually
  // seeking playback) only happens once, on release, not on every pixel of
  // drag — that per-pixel cancel/restart was the "sloppy" scrubber bug.
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const isDraggingRef = useRef(false);

  if (!bookId) return null;

  const maxIndex = Math.max(sentences.length - 1, 0);
  const displayIndex = dragIndex ?? Math.max(sentenceIndex, 0);

  const commitScrub = (index: number) => {
    play(index);
    setDragIndex(null);
  };

  const handlePlayPause = () => {
    if (isPaused) resume();
    else if (isPlaying) pause();
    else play();
  };

  const currentEstimate = estimateSecondsUpTo(sentences, displayIndex, rate);
  const totalEstimate = estimateSecondsUpTo(sentences, maxIndex, rate);

  return (
    <div className="sticky bottom-0 z-40 border-t border-border bg-bg-elevated px-3 py-2 sm:px-4">
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={maxIndex}
          value={displayIndex}
          disabled={sentences.length === 0}
          onPointerDown={() => {
            isDraggingRef.current = true;
          }}
          onChange={(e) => {
            const value = Number(e.target.value);
            setDragIndex(value);
            // Not part of an active pointer drag — a keyboard nudge (arrow
            // keys, Home/End) or a single click-to-jump on the track fires
            // exactly one change event, so seek immediately rather than
            // waiting for a pointerup that a keyboard interaction never sends.
            if (!isDraggingRef.current) commitScrub(value);
          }}
          onPointerUp={() => {
            isDraggingRef.current = false;
            if (dragIndex !== null) commitScrub(dragIndex);
          }}
          aria-label="Sentence position"
          className="w-full accent-accent"
        />
        <span
          className="shrink-0 text-xs tabular-nums text-fg-subtle"
          title="Estimated from word count and current speed — Web Speech has no exact position or duration API"
        >
          ~{formatEstimatedDuration(currentEstimate)} / ~{formatEstimatedDuration(totalEstimate)}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-fg" title={bookTitle}>
          {bookTitle}
        </p>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => skip(-1)}
            aria-label="Previous sentence"
            className="rounded-md p-1.5 text-fg-muted hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
          >
            ⏮
          </button>
          <button
            type="button"
            onClick={handlePlayPause}
            aria-label={isPlaying && !isPaused ? 'Pause' : 'Play'}
            className="rounded-full bg-accent px-3 py-1.5 font-medium text-accent-fg focus-visible:outline-2 focus-visible:outline-accent"
          >
            {isPlaying && !isPaused ? '⏸' : '▶'}
          </button>
          <button
            type="button"
            onClick={() => skip(1)}
            aria-label="Next sentence"
            className="rounded-md p-1.5 text-fg-muted hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
          >
            ⏭
          </button>
        </div>

        <label className="flex items-center gap-1 text-xs text-fg-muted">
          Speed
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            aria-label="Playback speed"
            className="w-16 accent-accent"
          />
          <span className="w-8 tabular-nums">{rate.toFixed(1)}x</span>
        </label>

        <label
          className="flex items-center gap-1 text-xs text-fg-muted"
          title={TONE_PRESET_DISCLAIMER}
        >
          Tone
          <select
            value={tonePreset}
            onChange={(e) => setTonePreset(e.target.value as TonePresetId)}
            aria-label={`Tone preset. ${TONE_PRESET_DISCLAIMER}`}
            className="rounded border border-border bg-surface px-1.5 py-1 text-fg"
          >
            {TONE_PRESET_ORDER.map((id) => (
              <option key={id} value={id}>
                {TONE_PRESETS[id].label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1 text-xs text-fg-muted">
          Voice
          <select
            value={voiceURI ?? ''}
            onChange={(e) => setVoice(e.target.value || undefined)}
            aria-label="Voice"
            className="max-w-32 rounded border border-border bg-surface px-1.5 py-1 text-fg"
          >
            <option value="">Auto</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name}
              </option>
            ))}
          </select>
        </label>

        <SleepTimerMenu />
      </div>
    </div>
  );
}
