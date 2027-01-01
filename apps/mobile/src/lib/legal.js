// Public pages on the Orbital website. EXPO_PUBLIC_WEB_URL is the site's origin, for example
// https://orbital.example.com, set per EAS environment.
const FALLBACK_WEB_URL = 'https://orbital.articskulk.com';

export function webBaseUrl() {
  const base = process.env.EXPO_PUBLIC_WEB_URL || process.env.EXPO_PUBLIC_APP_URL || FALLBACK_WEB_URL;
  return base.replace(/\/+$/, '');
}

export function privacyPolicyUrl() {
  return `${webBaseUrl()}/privacy-policy`;
}

export function deleteAccountInfoUrl() {
  return `${webBaseUrl()}/delete-account`;
}
