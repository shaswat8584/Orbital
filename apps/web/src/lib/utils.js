import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function applyTheme(theme) {
  const root = document.documentElement;
  const resolved = theme === 'system' ? 'dark' : theme;
  // Disable color transitions for a single paint frame so themed surfaces switch together.
  root.classList.add('theme-switching');
  root.setAttribute('data-theme', resolved);
  void root.offsetHeight;
  requestAnimationFrame(() => root.classList.remove('theme-switching'));
}
