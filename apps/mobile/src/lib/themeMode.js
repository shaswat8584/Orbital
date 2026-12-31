const VALID_THEME_MODES = [
  'dark',
  'light',
  'system',
  'sky-light',
  'sky-dark',
  'ink-light',
  'ink-dark',
  'sketch-lime',
  'sketch-citrus',
  'lagoon-dark',
  'comic',
  'retro',
];

export function normalizeThemeMode(mode) {
  if (VALID_THEME_MODES.includes(mode)) {
    return mode;
  }
  return 'dark';
}

export function resolveThemeScheme(mode, systemScheme) {
  const normalized = normalizeThemeMode(mode);
  if (
    normalized === 'light' ||
    normalized === 'sky-light' ||
    normalized === 'ink-light' ||
    normalized === 'sketch-lime' ||
    normalized === 'sketch-citrus' ||
    normalized === 'comic' ||
    normalized === 'retro'
  ) {
    return 'light';
  }
  if (
    normalized === 'dark' ||
    normalized === 'sky-dark' ||
    normalized === 'ink-dark' ||
    normalized === 'lagoon-dark'
  ) {
    return 'dark';
  }
  return systemScheme === 'light' ? 'light' : 'dark';
}
