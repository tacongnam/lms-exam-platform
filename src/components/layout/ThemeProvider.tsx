'use client';

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/components/ui/toast';
import { ConfirmModalProvider } from '@/components/ui/metro-modal';
import { UnsavedChangesProvider } from '@/components/layout/UnsavedChangesProvider';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface UIPreferences {
  theme: ThemeMode;
  accentColor: string;
  density: 'comfortable' | 'compact';
  fontSize: 'sm' | 'md' | 'lg';
  borderRadius: 'md' | 'lg' | 'full';
  graphicsQuality: 'auto' | 'low' | 'medium' | 'high';
  cameraSensitivity: number;
  movementSpeed: number;
  ambientAnimation: boolean;
  reducedMotion: boolean;
  showInteractionHints: boolean;
}

export const DEFAULT_UI_PREFERENCES: UIPreferences = {
  theme: 'dark',
  accentColor: '#008299',
  density: 'comfortable',
  fontSize: 'md',
  borderRadius: 'md',
  graphicsQuality: 'auto',
  cameraSensitivity: 1,
  movementSpeed: 1,
  ambientAnimation: true,
  reducedMotion: false,
  showInteractionHints: true,
};

interface ThemeContextValue {
  theme: 'light' | 'dark';
  themeMode: ThemeMode;
  prefs: UIPreferences;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  updatePrefs: (patch: Partial<UIPreferences>, userId?: string) => void;
  loadUserPrefs: (userId: string) => void;
  resetPrefs: (userId?: string) => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: 'dark',
  themeMode: 'dark',
  prefs: DEFAULT_UI_PREFERENCES,
  setThemeMode: () => {},
  toggleTheme: () => {},
  updatePrefs: () => {},
  loadUserPrefs: () => {},
  resetPrefs: () => {},
});

export function useTheme() {
  return React.useContext(ThemeContext);
}

const GLOBAL_THEME_KEY = 'lms_theme_mode';

function readSavedTheme(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(GLOBAL_THEME_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // Ignore
  }
  return 'dark';
}

function applyThemeToDom(mode: ThemeMode): 'light' | 'dark' {
  const prefersDark =
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved: 'light' | 'dark' =
    mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }
  return resolved;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60 * 1000, refetchOnWindowFocus: false },
        },
      })
  );

  // Start identically on SSR and initial client render ('dark') to avoid React hydration mismatch.
  const [prefs, setPrefs] = React.useState<UIPreferences>(DEFAULT_UI_PREFERENCES);
  const [theme, setTheme] = React.useState<'light' | 'dark'>('dark');
  const activeUserIdRef = React.useRef<string | null>(null);

  // Sync saved theme preference from localStorage strictly after mount.
  React.useEffect(() => {
    const saved = readSavedTheme();
    const resolved = applyThemeToDom(saved);
    const id = window.setTimeout(() => {
      setPrefs((prev) => ({ ...prev, theme: saved }));
      setTheme(resolved);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const loadUserPrefs = React.useCallback((userId: string) => {
    activeUserIdRef.current = userId;
    try {
      const raw = window.localStorage.getItem(`scholarexam:ui-preferences:${userId}`);
      if (raw) {
        const parsed = { ...DEFAULT_UI_PREFERENCES, ...JSON.parse(raw) } as UIPreferences;
        setPrefs(parsed);
        setTheme(applyThemeToDom(parsed.theme));
      }
    } catch {
      // Ignore
    }
  }, []);

  const updatePrefs = React.useCallback((patch: Partial<UIPreferences>, userId?: string) => {
    const uid = userId ?? activeUserIdRef.current;
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      if (patch.theme) {
        setTheme(applyThemeToDom(patch.theme));
        try {
          window.localStorage.setItem(GLOBAL_THEME_KEY, patch.theme);
        } catch {
          // Ignore
        }
      }
      if (uid) {
        try {
          window.localStorage.setItem(`scholarexam:ui-preferences:${uid}`, JSON.stringify(next));
        } catch {
          // Ignore
        }
      }
      return next;
    });
  }, []);

  const resetPrefs = React.useCallback((userId?: string) => {
    const uid = userId ?? activeUserIdRef.current;
    setPrefs(DEFAULT_UI_PREFERENCES);
    setTheme(applyThemeToDom(DEFAULT_UI_PREFERENCES.theme));
    if (uid) {
      try {
        window.localStorage.removeItem(`scholarexam:ui-preferences:${uid}`);
      } catch {
        // Ignore
      }
    }
  }, []);

  const setThemeMode = React.useCallback(
    (mode: ThemeMode) => updatePrefs({ theme: mode }),
    [updatePrefs]
  );

  const toggleTheme = React.useCallback(() => {
    setThemeMode(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setThemeMode]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider
        value={{
          theme,
          themeMode: prefs.theme,
          prefs,
          setThemeMode,
          toggleTheme,
          updatePrefs,
          loadUserPrefs,
          resetPrefs,
        }}
      >
        <ToastProvider>
          <ConfirmModalProvider>
            <UnsavedChangesProvider>{children}</UnsavedChangesProvider>
          </ConfirmModalProvider>
        </ToastProvider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}
