import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeThemeMode, resolveThemeScheme } from '../src/lib/themeMode.js';

test('normalizeThemeMode accepts all 12 themes and falls back to dark', () => {
  for (const mode of [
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
  ]) {
    assert.equal(normalizeThemeMode(mode), mode);
  }
  assert.equal(normalizeThemeMode('unknown'), 'dark');
  assert.equal(normalizeThemeMode(undefined), 'dark');
});

test('resolveThemeScheme maps light/dark status bar schemes accurately', () => {
  assert.equal(resolveThemeScheme('light', 'dark'), 'light');
  assert.equal(resolveThemeScheme('sky-light', 'dark'), 'light');
  assert.equal(resolveThemeScheme('ink-light', 'dark'), 'light');
  assert.equal(resolveThemeScheme('sketch-lime', 'dark'), 'light');
  assert.equal(resolveThemeScheme('sketch-citrus', 'dark'), 'light');
  assert.equal(resolveThemeScheme('comic', 'dark'), 'light');
  assert.equal(resolveThemeScheme('retro', 'dark'), 'light');
  assert.equal(resolveThemeScheme('dark', 'light'), 'dark');
  assert.equal(resolveThemeScheme('sky-dark', 'light'), 'dark');
  assert.equal(resolveThemeScheme('ink-dark', 'light'), 'dark');
  assert.equal(resolveThemeScheme('lagoon-dark', 'light'), 'dark');
  assert.equal(resolveThemeScheme('system', 'light'), 'light');
  assert.equal(resolveThemeScheme('system', 'dark'), 'dark');
});
