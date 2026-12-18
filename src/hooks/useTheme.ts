import { useCallback, useEffect, useState } from 'react';
import type { ThemeMode } from '../types';

const STORAGE_KEY = 'trainer_meow_theme';

function readInitialTheme(): ThemeMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'bw' ? 'bw' : 'pastel';
  } catch {
    return 'pastel';
  }
}

function applyThemeToDom(theme: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.getElementById('theme-color-meta');
  if (meta) {
    meta.setAttribute('content', theme === 'bw' ? '#0D0D0D' : '#FDECEF');
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    applyThemeToDom(next);
    setThemeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'pastel' ? 'bw' : 'pastel');
  }, [theme, setTheme]);

  return { theme, setTheme, toggleTheme };
}
