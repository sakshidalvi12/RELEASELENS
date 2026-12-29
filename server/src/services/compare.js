import { flattenToMap } from './flatten.js';

function deepEqual(a, b) {
  if (a === b) return true;

  const aIsArray = Array.isArray(a);
  const bIsArray = Array.isArray(b);

  if (aIsArray || bIsArray) {
    if (!aIsArray || !bIsArray) return false;
    if (a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }

  const aIsObject = a !== null && typeof a === 'object';
  const bIsObject = b !== null && typeof b === 'object';

  if (!aIsObject || !bIsObject) return false;

  const aKeys = Object.keys(a).sort();
  const bKeys = Object.keys(b).sort();
  if (aKeys.length !== bKeys.length) return false;

  return aKeys.every(
    (key, index) => key === bKeys[index] && deepEqual(a[key], b[key])
  );
}

export function compareConfigurations(source, target) {
  const sourceMap = flattenToMap(source);
  const targetMap = flattenToMap(target);
  const allPaths = Array.from(new Set([...sourceMap.keys(), ...targetMap.keys()])).sort((a, b) =>
    a.localeCompare(b)
  );

  const differences = [];

  for (const path of allPaths) {
    const inSource = sourceMap.has(path);
    const inTarget = targetMap.has(path);
    const sourceValue = inSource ? sourceMap.get(path) : undefined;
    const targetValue = inTarget ? targetMap.get(path) : undefined;

    let changeType;
    if (inSource && !inTarget) {
      changeType = 'removed';
    } else if (!inSource && inTarget) {
      changeType = 'added';
    } else if (deepEqual(sourceValue, targetValue)) {
      changeType = 'unchanged';
    } else {
      changeType = 'modified';
    }

    differences.push({
      path,
      changeType,
      sourceValue: inSource ? sourceValue : null,
      targetValue: inTarget ? targetValue : null,
      sourcePresent: inSource,
      targetPresent: inTarget
    });
  }

  return differences;
}

export function summarizeDifferences(differences) {
  return differences.reduce(
    (summary, difference) => {
      summary[difference.changeType] += 1;
      return summary;
    },
    { added: 0, removed: 0, modified: 0, unchanged: 0 }
  );
}
