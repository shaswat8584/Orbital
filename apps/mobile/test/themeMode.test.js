import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeThemeMode, resolveThemeScheme } from '../src/lib/themeMode.js';

test('normalizeThemeMode accepts all 6 themes and falls back to dark', () => {
  for (const mode of ['dark', 'light', 'system', 'sky-light', 'sky-dark', 'retro']) {
    assert.equal(normalizeThemeMode(mode), mode);
  }
  assert.equal(normalizeThemeMode('unknown'), 'dark');
  assert.equal(normalizeThemeMode(undefined), 'dark');
});

test('resolveThemeScheme maps light/dark status bar schemes accurately', () => {
  assert.equal(resolveThemeScheme('light', 'dark'), 'light');
  assert.equal(resolveThemeScheme('sky-light', 'dark'), 'light');
  assert.equal(resolveThemeScheme('retro', 'dark'), 'light');
  assert.equal(resolveThemeScheme('dark', 'light'), 'dark');
  assert.equal(resolveThemeScheme('sky-dark', 'light'), 'dark');
  assert.equal(resolveThemeScheme('system', 'light'), 'light');
  assert.equal(resolveThemeScheme('system', 'dark'), 'dark');
});
