import { describe, it, expect } from 'vitest';
import { validateEnv } from '../src/config/env.js';

describe('Environment Configuration Validation', () => {
  const validMockEnv = {
    NODE_ENV: 'test',
    PORT: '5000',
    WEB_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'postgresql://postgres:password@localhost:5432/test',
    SESSION_SECRET: 'super-secure-secret-key-that-is-long-enough',
    SESSION_COOKIE_NAME: 'orbital.sid',
  };

  it('validates a complete and valid environment configuration', () => {
    const parsed = validateEnv(validMockEnv);
    expect(parsed.PORT).toBe(5000);
    expect(parsed.NODE_ENV).toBe('test');
    expect(parsed.DATABASE_URL).toBe('postgresql://postgres:password@localhost:5432/test');
  });

  it('throws a descriptive error when required DATABASE_URL is missing', () => {
    const invalidEnv = { ...validMockEnv, DATABASE_URL: '' };
    expect(() => validateEnv(invalidEnv)).toThrowError(/DATABASE_URL/);
  });

  it('throws a descriptive error when SESSION_SECRET is too short', () => {
    const invalidEnv = { ...validMockEnv, SESSION_SECRET: 'short' };
    expect(() => validateEnv(invalidEnv)).toThrowError(/SESSION_SECRET must be at least 16 characters/);
  });

  it('throws an error when WEB_ORIGIN is not a valid URL', () => {
    const invalidEnv = { ...validMockEnv, WEB_ORIGIN: 'not-a-url' };
    expect(() => validateEnv(invalidEnv)).toThrowError(/WEB_ORIGIN/);
  });
});
