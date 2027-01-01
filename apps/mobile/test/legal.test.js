import test from 'node:test';
import assert from 'node:assert/strict';

test('builds the public page links from the web origin without a double slash', async () => {
  process.env.EXPO_PUBLIC_WEB_URL = 'https://orbital.example.com/';
  const { privacyPolicyUrl, deleteAccountInfoUrl } = await import('../src/lib/legal.js');
  assert.equal(privacyPolicyUrl(), 'https://orbital.example.com/privacy-policy');
  assert.equal(deleteAccountInfoUrl(), 'https://orbital.example.com/delete-account');
  delete process.env.EXPO_PUBLIC_WEB_URL;
});
