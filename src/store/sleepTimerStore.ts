import { create } from 'zustand';
import { usePlayerStore } from './playerStore';

export type SleepTimerMode = 'off' | 'minutes' | 'chapterEnd';

interface SleepTimerState {
  mode: SleepTimerMode;
  /** Wall-clock deadline (ms epoch) for 'minutes' mode; null otherwise. */
  deadlineAt: number | null;
  timeoutId: ReturnType<typeof setTimeout> | null;

  /** "Stop after N minutes" — a real wall-clock timer that calls pause(). */
  startMinutes: (minutes: number) => void;
  /** "Stop at chapter end" — a flag; playerStore checks it at the chapter boundary, not on a clock. */
  startStopAtChapterEnd: () => void;
  cancel: () => void;
}

export const useSleepTimerStore = create<SleepTimerState>()((set, get) => ({
  mode: 'off',
  deadlineAt: null,
  timeoutId: null,

  startMinutes: (minutes) => {
    const { timeoutId } = get();
    if (timeoutId) clearTimeout(timeoutId);
    const ms = minutes * 60_000;
    const newTimeoutId = setTimeout(() => {
      usePlayerStore.getState().pause();
      set({ mode: 'off', deadlineAt: null, timeoutId: null });
    }, ms);
    set({ mode: 'minutes', deadlineAt: Date.now() + ms, timeoutId: newTimeoutId });
  },

  startStopAtChapterEnd: () => {
    const { timeoutId } = get();
    if (timeoutId) clearTimeout(timeoutId);
    set({ mode: 'chapterEnd', deadlineAt: null, timeoutId: null });
  },

  cancel: () => {
    const { timeoutId } = get();
    if (timeoutId) clearTimeout(timeoutId);
    set({ mode: 'off', deadlineAt: null, timeoutId: null });
  },
}));
