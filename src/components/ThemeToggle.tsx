import { useSettingsStore, type ThemePreference } from '../store/settingsStore';

const CYCLE: ThemePreference[] = ['dark', 'light', 'system'];

const LABEL: Record<ThemePreference, string> = {
  dark: 'Dark',
  light: 'Light',
  system: 'System',
};

export function ThemeToggle() {
  const themePreference = useSettingsStore((s) => s.themePreference);
  const setThemePreference = useSettingsStore((s) => s.setThemePreference);

  const cycleNext = () => {
    const next = CYCLE[(CYCLE.indexOf(themePreference) + 1) % CYCLE.length];
    setThemePreference(next);
  };

  return (
    <button
      type="button"
      onClick={cycleNext}
      className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
      aria-label={`Theme: ${LABEL[themePreference]}. Click to change.`}
    >
      {LABEL[themePreference]}
    </button>
  );
}
