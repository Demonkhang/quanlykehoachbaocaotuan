import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  themeMode: ThemeMode;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  toggleDark: () => void;
  cycleThemeMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('theme_mode') as ThemeMode | null;
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
      const legacy = localStorage.getItem('theme');
      if (legacy === 'dark') return 'dark';
    } catch {}
    return 'light';
  });

  const [isDark, setIsDark] = useState<boolean>(() => resolveIsDark(themeMode));

  useEffect(() => {
    const apply = () => {
      const dark = resolveIsDark(themeMode);
      setIsDark(dark);
      const root = document.documentElement;
      if (dark) root.classList.add('dark');
      else root.classList.remove('dark');
    };

    apply();
    try {
      localStorage.setItem('theme_mode', themeMode);
      localStorage.setItem('theme', resolveIsDark(themeMode) ? 'dark' : 'light');
    } catch {}

    if (themeMode === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => apply();
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [themeMode]);

  const setThemeMode = (mode: ThemeMode) => setThemeModeState(mode);
  const toggleDark = () => setThemeModeState((prev) => (resolveIsDark(prev) ? 'light' : 'dark'));
  const cycleThemeMode = () =>
    setThemeModeState((prev) => (prev === 'light' ? 'dark' : prev === 'dark' ? 'system' : 'light'));

  return (
    <ThemeContext.Provider value={{ themeMode, isDark, setThemeMode, toggleDark, cycleThemeMode }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      themeMode: 'light',
      isDark: false,
      setThemeMode: () => {},
      toggleDark: () => {},
      cycleThemeMode: () => {}
    };
  }
  return ctx;
}
