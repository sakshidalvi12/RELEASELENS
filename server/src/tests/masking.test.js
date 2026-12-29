import { describe, it, expect } from 'vitest';
import { validateSnapshot, isForbiddenKey } from '../services/snapshotValidation.js';
import { maskConfiguration, hmacFingerprint } from '../services/snapshotMasking.js';
import { isSensitiveKey, isMaskedValue, MASKED_PLACEHOLDER, displayValue } from '../services/masking.js';

const SECRET = 'unit-test-hmac-key-0123456789abcdef';

describe('validateSnapshot', () => {
  it('requires an object at the root', () => {
    expect(validateSnapshot([1, 2]).valid).toBe(false);
    expect(validateSnapshot('x').valid).toBe(false);
    expect(validateSnapshot({}).valid).toBe(true);
  });

  it('rejects forbidden keys', () => {
    expect(validateSnapshot({ 'a.b': 1 }).valid).toBe(false);
    expect(validateSnapshot({ $where: 1 }).valid).toBe(false);
    expect(validateSnapshot({ __proto__: 1 }).valid).toBe(true);
    expect(validateSnapshot({ constructor: 1 }).valid).toBe(false);
    expect(validateSnapshot({ prototype: 1 }).valid).toBe(false);
  });

  it('allows 6 levels of nesting and rejects deeper', () => {
    const allowed = { a: { b: { c: { d: { e: { f: { g: 1 } } } } } } };
    expect(validateSnapshot(allowed).valid).toBe(true);
    const tooDeep = { a: { b: { c: { d: { e: { f: { g: { h: 1 } } } } } } } };
    expect(validateSnapshot(tooDeep).valid).toBe(false);
  });

  it('rejects more than 500 keys', () => {
    const big = {};
    for (let i = 0; i < 501; i += 1) big[`key${i}`] = i;
    expect(validateSnapshot(big).valid).toBe(false);
  });

  it('rejects a configuration larger than 200 KB', () => {
    const big = { text: 'x'.repeat(200 * 1024 + 1) };
    expect(validateSnapshot(big).valid).toBe(false);
  });

  it('isForbiddenKey reports why a key is rejected', () => {
    expect(isForbiddenKey('normal_key')).toBe(false);
    expect(isForbiddenKey('$set')).toBe(true);
    expect(isForbiddenKey('nested.key')).toBe(true);
  });
});

describe('masking', () => {
  it('detects sensitive key names', () => {
    expect(isSensitiveKey('DB_PASSWORD')).toBe(true);
    expect(isSensitiveKey('API_KEY')).toBe(true);
    expect(isSensitiveKey('apiKey')).toBe(true);
    expect(isSensitiveKey('PRIVATE_KEY')).toBe(true);
    expect(isSensitiveKey('DATABASE_URL')).toBe(true);
    expect(isSensitiveKey('CONNECTION_STRING')).toBe(true);
    expect(isSensitiveKey('NODE_ENV')).toBe(false);
    expect(isSensitiveKey('TIMEOUT_MS')).toBe(false);
  });

  it('never stores a plaintext secret', () => {
    const masked = maskConfiguration({ DB_PASSWORD: 'hunter2' }, SECRET);
    expect(JSON.stringify(masked)).not.toContain('hunter2');
    expect(isMaskedValue(masked.DB_PASSWORD)).toBe(true);
    expect(masked.DB_PASSWORD.algorithm).toBe('HMAC-SHA256');
    expect(masked.DB_PASSWORD.fingerprint).toHaveLength(64);
  });

  it('produces the same fingerprint for the same value and a different one for a different value', () => {
    const a = maskConfiguration({ API_KEY: 'same' }, SECRET);
    const b = maskConfiguration({ API_KEY: 'same' }, SECRET);
    const c = maskConfiguration({ API_KEY: 'different' }, SECRET);
    expect(a.API_KEY.fingerprint).toBe(b.API_KEY.fingerprint);
    expect(a.API_KEY.fingerprint).not.toBe(c.API_KEY.fingerprint);
  });

  it('masks nested sensitive keys', () => {
    const masked = maskConfiguration(
      { db: { password: 'secret-value' }, normal: 1 },
      SECRET
    );
    expect(JSON.stringify(masked)).not.toContain('secret-value');
    expect(isMaskedValue(masked.db.password)).toBe(true);
    expect(masked.normal).toBe(1);
  });

  it('keeps non-sensitive values unchanged', () => {
    const config = { NODE_ENV: 'production', TIMEOUT_MS: 5000, CACHE_ENABLED: true };
    expect(maskConfiguration(config, SECRET)).toEqual(config);
  });

  it('produces a stable fingerprint regardless of object key order', () => {
    const a = hmacFingerprint({ x: 1, y: 2 }, SECRET);
    const b = hmacFingerprint({ y: 2, x: 1 }, SECRET);
    expect(a).toBe(b);
  });

  it('displays masked values as dots', () => {
    const masked = maskConfiguration({ TOKEN: 'abc' }, SECRET);
    expect(displayValue(masked.TOKEN)).toBe(MASKED_PLACEHOLDER);
    expect(displayValue(undefined)).toBe('(not set)');
    expect(displayValue(null)).toBe('null');
  });
});
