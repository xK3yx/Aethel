import { useEffect } from 'react';
import { resolveThemeMode, useSettingsStore } from '../store/settingsStore';

// Applies the resolved theme mode to <html class="dark|light"> and keeps it in
// sync with OS-level changes when the user's preference is 'system'.
export function useApplyTheme() {
  const themePreference = useSettingsStore((s) => s.themePreference);

  useEffect(() => {
    const root = document.documentElement;

    const apply = () => {
      const mode = resolveThemeMode(themePreference);
      root.classList.toggle('dark', mode === 'dark');
      root.classList.toggle('light', mode === 'light');
      root.style.colorScheme = mode;
    };

    apply();

    if (themePreference !== 'system') return;
    const mql = window.matchMedia('(prefers-color-scheme: light)');
    mql.addEventListener('change', apply);
    return () => mql.removeEventListener('change', apply);
  }, [themePreference]);
}
