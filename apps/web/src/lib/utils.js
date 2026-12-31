import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

// Pass the clicked element as origin to reveal the new theme from it. Only the optional themes animate.
export function applyTheme(theme, origin) {
  const root = document.documentElement;
  const resolved = theme === 'system' ? 'dark' : theme;
  const animated = /^(sky|ink|sketch|lagoon|comic|retro)/;
  const changes = resolved !== root.dataset.theme &&
    (animated.test(resolved) || animated.test(root.dataset.theme || ''));
  if (!origin || !changes || !document.startViewTransition ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setTheme(root, resolved);
    return;
  }

  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.classList.add('theme-reveal');
  const transition = document.startViewTransition(() => setTheme(root, resolved));
  transition.ready
    .then(() => root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      {
        duration: 650,
        easing: resolved === 'retro' ? 'steps(14)' : 'cubic-bezier(0.22, 1, 0.36, 1)',
        pseudoElement: '::view-transition-new(root)',
      }
    ))
    .catch(() => { /* A newer switch replaced this one. The theme is still applied. */ });
  transition.finished.finally(() => root.classList.remove('theme-reveal'));
}

function setTheme(root, resolved) {
  // Disable color transitions for a single paint frame so themed surfaces switch together.
  root.classList.add('theme-switching');
  root.setAttribute('data-theme', resolved);
  void root.offsetHeight;
  requestAnimationFrame(() => root.classList.remove('theme-switching'));
}
