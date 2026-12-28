import { useSyncExternalStore } from 'react';

// Themes with their own shapes and motion live in styles/themes.css. "dark" is the default.
export const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark', description: 'Low-light optimized' },
  { id: 'light', label: 'Light', description: 'High-contrast bright' },
  { id: 'system', label: 'System', description: 'Match OS preference' },
  { id: 'sky-light', label: 'Sky light', description: 'White page, pastel cards', swatches: ['#1E1E1E', '#DDEEFD', '#E6DDF1', '#D5EDDA', '#F7EED5'] },
  { id: 'sky-dark', label: 'Sky dark', description: 'Charcoal, muted pastels', swatches: ['#0D0E10', '#223649', '#352E47', '#223B31', '#413923'] },
  { id: 'retro', label: 'Retro', description: 'Pixel folders and windows', swatches: ['#3B2622', '#F6BE96', '#A9D9BC', '#A9CBEE', '#CDB8EA'] },
];

// What the sun and moon button switches to. Retro has no second version.
export const THEME_PAIRS = { dark: 'light', light: 'dark', 'sky-dark': 'sky-light', 'sky-light': 'sky-dark' };

export const isDarkTheme = (theme) => theme === 'dark' || theme === 'sky-dark';

function subscribe(onChange) {
  const observer = new window.MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

// The theme on screen, including one that is only being previewed.
export function useTheme() {
  return useSyncExternalStore(subscribe, () => document.documentElement.getAttribute('data-theme') || 'dark');
}
