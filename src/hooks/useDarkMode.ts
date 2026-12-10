import { useTheme } from '../context/ThemeContext';

export function useDarkMode() {
  const { isDark, toggleDark, themeMode, setThemeMode, cycleThemeMode } = useTheme();
  return { isDark, toggleDark, themeMode, setThemeMode, cycleThemeMode };
}
