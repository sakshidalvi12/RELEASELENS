import { isPlainObject } from './snapshotValidation.js';
import { isMaskedValue } from './masking.js';

function isMaskedWrapper(value) {
  return isMaskedValue(value);
}

export function flattenConfiguration(configuration, prefix = '') {
  const entries = [];

  if (!isPlainObject(configuration)) {
    return entries;
  }

  const keys = Object.keys(configuration).sort();

  for (const key of keys) {
    const path = prefix ? `${prefix}.${key}` : key;
    const value = configuration[key];

    if (isMaskedWrapper(value)) {
      entries.push({ path, value });
      continue;
    }

    if (isPlainObject(value)) {
      const childKeys = Object.keys(value);
      if (childKeys.length === 0) {
        entries.push({ path, value: {} });
      } else {
        entries.push(...flattenConfiguration(value, path));
      }
      continue;
    }

    entries.push({ path, value });
  }

  return entries.sort((a, b) => a.path.localeCompare(b.path));
}

export function flattenToMap(configuration) {
  const map = new Map();
  for (const entry of flattenConfiguration(configuration)) {
    map.set(entry.path, entry.value);
  }
  return map;
}
