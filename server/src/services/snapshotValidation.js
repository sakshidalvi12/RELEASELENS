const MAX_DEPTH = 6;
const MAX_KEYS = 500;
const MAX_BYTES = 200 * 1024;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const SNAPSHOT_LIMITS = { MAX_DEPTH, MAX_KEYS, MAX_BYTES };

export function isPlainObject(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === '[object Object]'
  );
}

export function isForbiddenKey(key) {
  if (typeof key !== 'string') return true;
  if (key.length === 0) return true;
  if (key.includes('.')) return true;
  if (key.startsWith('$')) return true;
  if (FORBIDDEN_KEYS.has(key)) return true;
  return false;
}

export function validateSnapshot(configuration) {
  if (!isPlainObject(configuration)) {
    return { valid: false, message: 'The configuration root must be a JSON object.' };
  }

  let byteLength = 0;
  try {
    byteLength = Buffer.byteLength(JSON.stringify(configuration), 'utf8');
  } catch {
    return { valid: false, message: 'The configuration is not serializable.' };
  }

  if (byteLength > MAX_BYTES) {
    return {
      valid: false,
      message: `The configuration is ${byteLength} bytes. The limit is ${MAX_BYTES} bytes (200 KB).`
    };
  }

  let keyCount = 0;
  let invalidKey = null;
  let maxDepthFound = 0;

  function walk(node, depth, pathPrefix) {
    maxDepthFound = Math.max(maxDepthFound, depth);
    if (depth > MAX_DEPTH) {
      return;
    }
    for (const key of Object.keys(node)) {
      keyCount += 1;
      if (!invalidKey && isForbiddenKey(key)) {
        invalidKey = `${pathPrefix}${key}`;
      }
      const value = node[key];
      if (isPlainObject(value) && Object.keys(value).length > 0) {
        walk(value, depth + 1, `${pathPrefix}${key}.`);
      }
    }
  }

  walk(configuration, 0, '');

  if (keyCount > MAX_KEYS) {
    return {
      valid: false,
      message: `The configuration has ${keyCount} keys. The limit is ${MAX_KEYS} keys.`
    };
  }

  if (maxDepthFound > MAX_DEPTH) {
    return {
      valid: false,
      message: `The configuration is ${maxDepthFound} levels deep. The limit is ${MAX_DEPTH} levels.`
    };
  }

  if (invalidKey) {
    return {
      valid: false,
      message: `The key "${invalidKey}" is not allowed. Keys cannot contain ".", start with "$", or be named __proto__, constructor or prototype.`
    };
  }

  return { valid: true, message: null, keyCount, byteLength, depth: maxDepthFound };
}
