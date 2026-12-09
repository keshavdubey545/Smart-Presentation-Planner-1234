import { useEffect, useState } from 'react';
import { FONT_OPTIONS, type FontChoice, type ThemeMode } from '../../shared/themeTokens.ts';

const THEME_KEY = 'spp_pref_theme';
const FONT_KEY = 'spp_pref_font';
const ANIM_KEY = 'spp_pref_animations';

function readStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function readStoredFont(): FontChoice {
  try {
    const val = localStorage.getItem(FONT_KEY);
    if (FONT_OPTIONS.some((f) => f.id === val)) return val as FontChoice;
  } catch {
    // ignore
  }
  return 'rounded';
}

function readStoredAnimations(): boolean {
  try {
    const val = localStorage.getItem(ANIM_KEY);
    if (val === 'false') return false;
    if (val === 'true') return true;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return true;
}

export function usePreferences() {
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const [font, setFont] = useState<FontChoice>(readStoredFont);
  const [animationsEnabled, setAnimationsEnabled] = useState<boolean>(readStoredAnimations);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme, resolvedTheme]);

  useEffect(() => {
    const option = FONT_OPTIONS.find((f) => f.id === font) || FONT_OPTIONS[0];
    document.documentElement.style.setProperty('--font-app', option.family);
    try {
      localStorage.setItem(FONT_KEY, font);
    } catch {
      // ignore
    }
  }, [font]);

  useEffect(() => {
    document.documentElement.setAttribute('data-animations', animationsEnabled ? 'on' : 'off');
    try {
      localStorage.setItem(ANIM_KEY, String(animationsEnabled));
    } catch {
      // ignore
    }
  }, [animationsEnabled]);

  return {
    theme,
    setTheme,
    resolvedTheme,
    font,
    setFont,
    animationsEnabled,
    setAnimationsEnabled,
  };
}
