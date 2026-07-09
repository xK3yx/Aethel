import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SummarizerMode } from '../services/summary';

// 'system' follows prefers-color-scheme; 'dark'/'light' are explicit manual overrides.
export type ThemePreference = 'system' | 'dark' | 'light';

interface SettingsState {
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  summarizerMode: SummarizerMode;
  setSummarizerMode: (mode: SummarizerMode) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      // Dark-first: unset preference resolves to dark even if the OS reports light,
      // unless the user explicitly picks 'system' or 'light'.
      themePreference: 'dark',
      setThemePreference: (pref) => set({ themePreference: pref }),
      summarizerMode: 'extractive',
      setSummarizerMode: (mode) => set({ summarizerMode: mode }),
    }),
    { name: 'aethel-settings' },
  ),
);

export function resolveThemeMode(pref: ThemePreference): 'dark' | 'light' {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return pref;
}
