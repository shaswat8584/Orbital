const VALID_THEME_MODES = ['dark', 'light', 'system', 'sky-light', 'sky-dark', 'retro'];

export function normalizeThemeMode(mode) {
  if (VALID_THEME_MODES.includes(mode)) {
    return mode;
  }
  return 'dark';
}

export function resolveThemeScheme(mode, systemScheme) {
  const normalized = normalizeThemeMode(mode);
  if (normalized === 'light' || normalized === 'sky-light' || normalized === 'retro') {
    return 'light';
  }
  if (normalized === 'dark' || normalized === 'sky-dark') {
    return 'dark';
  }
  return systemScheme === 'light' ? 'light' : 'dark';
}
