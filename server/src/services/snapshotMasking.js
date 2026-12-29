import crypto from 'node:crypto';
import { isMaskedValue, isSensitiveKey } from './masking.js';
import { isPlainObject } from './snapshotValidation.js';

function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}

export function hmacFingerprint(value, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(canonicalJson(value))
    .digest('hex');
}

export function maskConfiguration(configuration, secret) {
  if (!secret) {
    throw new Error('SNAPSHOT_HMAC_KEY is required to store configuration snapshots.');
  }

  function walk(node) {
    if (Array.isArray(node)) {
      return node.map((item) => (isPlainObject(item) ? walk(item) : item));
    }

    const result = {};
    for (const key of Object.keys(node)) {
      const value = node[key];
      if (isSensitiveKey(key)) {
        result[key] = {
          __masked: true,
          algorithm: 'HMAC-SHA256',
          fingerprint: hmacFingerprint(value, secret)
        };
      } else if (isPlainObject(value)) {
        result[key] = walk(value);
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  return walk(configuration);
}

export function maskReportValue(value) {
  if (isMaskedValue(value)) {
    return { masked: true, algorithm: value.algorithm, fingerprint: value.fingerprint };
  }
  return value;
}

export function containsMaskedValues(configuration) {
  if (!configuration || typeof configuration !== 'object') return false;
  return Object.values(configuration).some(
    (value) =>
      isMaskedValue(value) ||
      (isPlainObject(value) && !isMaskedValue(value) && containsMaskedValues(value))
  );
}

export function canonicalJsonOf(value) {
  return canonicalJson(value);
}
