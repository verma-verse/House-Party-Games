import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { nextTheme, normalizeTheme, THEME_STORAGE_KEY } from '../lib/theme';
import type { Theme } from '../lib/theme';

const ThemeContext = createContext<{ theme: Theme; toggleTheme: () => void } | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // index.html applies the saved preference before React and styles load.
  const [theme, setTheme] = useState<Theme>(() => normalizeTheme(document.documentElement.dataset.theme));

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    const color = getComputedStyle(root).getPropertyValue('--hp-paper').trim();
    if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [theme]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === THEME_STORAGE_KEY || event.key === null) setTheme(normalizeTheme(event.newValue));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = nextTheme(theme);
    setTheme(next);
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* In-memory preference still works. */ }
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('ThemeProvider is missing.');
  return context;
}
