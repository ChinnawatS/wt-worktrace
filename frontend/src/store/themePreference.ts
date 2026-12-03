import { useSyncExternalStore } from 'react';

export const themeOptions = ['light', 'dark', 'system'] as const;
export type ThemePreference = typeof themeOptions[number];

const themeChange = 'wt:theme-change';

export function getThemePreference(): ThemePreference {
  const saved = localStorage.getItem('wt_theme');
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function applyThemePreference(theme: ThemePreference): void {
  document.documentElement.dataset.theme = theme;
}

export function setThemePreference(theme: ThemePreference): void {
  localStorage.setItem('wt_theme', theme);
  applyThemePreference(theme);
  window.dispatchEvent(new Event(themeChange));
}

function subscribe(listener: () => void): () => void {
  window.addEventListener(themeChange, listener);
  return () => window.removeEventListener(themeChange, listener);
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getThemePreference);
}
