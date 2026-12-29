export const SEVERITIES = ['Critical', 'Warning', 'Informational', 'Expected'];

export const SEVERITY_RANK = { Critical: 4, Warning: 3, Informational: 2, Expected: 1 };

const API_VERSION_KEY = 'API_VERSION';
const NODE_ENV_KEY = 'NODE_ENV';
const LOG_LEVEL_KEY = 'LOG_LEVEL';
const FEATURE_PREFIX = /^FEATURE_/i;

export function parseVersion(value) {
  return String(value)
    .replace(/^[vV]/, '')
    .split('.')
    .map((part) => parseInt(part, 10) || 0);
}

export function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  const length = Math.max(left.length, right.length);

  for (let i = 0; i < length; i += 1) {
    const l = left[i] || 0;
    const r = right[i] || 0;
    if (l !== r) return l < r ? -1 : 1;
  }
  return 0;
}

function valuesEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => valuesEqual(item, b[index]));
  }
  if (typeof a === 'object') {
    const aKeys = Object.keys(a).sort();
    const bKeys = Object.keys(b).sort();
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every((key, index) => key === bKeys[index] && valuesEqual(a[key], b[key]));
  }
  return false;
}

function isMaskedValue(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    value.__masked === true &&
    typeof value.fingerprint === 'string'
  );
}

function environmentMatches(rule, environmentType) {
  const types = rule.environmentTypes;
  if (!Array.isArray(types) || types.length === 0) return true;
  return types.includes(environmentType);
}

function lastSegment(path) {
  return path.split('.').pop();
}

function finding(difference, severity, rule, reason, recommendation) {
  return {
    path: difference.path,
    changeType: difference.changeType,
    sourceValue: difference.sourceValue ?? null,
    targetValue: difference.targetValue ?? null,
    severity,
    rule,
    reason,
    recommendation
  };
}

function validationFinding(difference, environmentType, policy) {
  const requiredKeys = policy?.requiredKeys ?? [];
  const rules = policy?.rules ?? [];
  const path = difference.path;
  const targetValue = difference.targetValue;

  if (requiredKeys.includes(path) && difference.changeType === 'removed') {
    return finding(
      difference,
      'Critical',
      'required-key-missing',
      `${path} is required but missing from the ${environmentType} target configuration.`,
      `Add ${path} to the target environment with the value used in the source environment.`
    );
  }

  if (!difference.targetPresent && difference.changeType !== 'removed') {
    return null;
  }

  for (const rule of rules) {
    if (rule.key !== path) continue;
    if (!environmentMatches(rule, environmentType)) continue;

    if (rule.mustEqual !== undefined && !valuesEqual(targetValue, rule.mustEqual)) {
      return finding(
        difference,
        'Critical',
        'must-equal',
        `${path} must equal ${JSON.stringify(rule.mustEqual)} in ${environmentType}, but it is ${JSON.stringify(targetValue)}.`,
        `Set ${path} to ${JSON.stringify(rule.mustEqual)} in the target environment.`
      );
    }

    if (rule.minVersion !== undefined && typeof targetValue === 'string') {
      if (compareVersions(targetValue, rule.minVersion) < 0) {
        return finding(
          difference,
          'Critical',
          'minimum-version',
          `${path} is ${targetValue}, below the ${environmentType} minimum of ${rule.minVersion}.`,
          `Raise ${path} in the target environment to ${rule.minVersion} or later.`
        );
      }
    }
  }

  return null;
}

function classification(difference, environmentType) {
  const path = difference.path;
  const key = lastSegment(path);
  const changeType = difference.changeType;
  const sourceValue = difference.sourceValue;
  const targetValue = difference.targetValue;

  if (changeType === 'modified' && key === NODE_ENV_KEY) {
    return finding(
      difference,
      'Expected',
      'node-env-differs',
      `${NODE_ENV_KEY} is expected to differ between environments.`,
      'No action needed. Confirm the value matches the target environment name.'
    );
  }

  if (
    changeType === 'modified' &&
    key === API_VERSION_KEY &&
    typeof sourceValue === 'string' &&
    typeof targetValue === 'string' &&
    compareVersions(targetValue, sourceValue) < 0
  ) {
    return finding(
      difference,
      'Warning',
      'api-version-older-in-target',
      `${API_VERSION_KEY} is ${targetValue} in the target and ${sourceValue} in the source. The target is running an older API version.`,
      `Update ${API_VERSION_KEY} in the target environment to ${sourceValue} before release.`
    );
  }

  if (changeType === 'modified' && key === LOG_LEVEL_KEY) {
    return finding(
      difference,
      'Informational',
      'log-level-differs',
      `${LOG_LEVEL_KEY} is ${sourceValue} in the source and ${targetValue} in the target.`,
      'Confirm the target log level is intentional for this environment.'
    );
  }

  if (FEATURE_PREFIX.test(key)) {
    return finding(
      difference,
      'Warning',
      'feature-flag-change',
      `${key} is ${changeType} between the source and target environments.`,
      `Confirm that ${key} = ${JSON.stringify(targetValue ?? null)} is intended for the target environment.`
    );
  }

  if (isMaskedValue(sourceValue) || isMaskedValue(targetValue)) {
    return finding(
      difference,
      'Informational',
      'sensitive-value-differs',
      'A sensitive value differs between environments.',
      'Compare the secret out of band. ReleaseLens stores fingerprints, not secret values.'
    );
  }

  if (changeType === 'added' || changeType === 'removed') {
    return finding(
      difference,
      'Warning',
      'key-added-or-removed',
      `${key} is ${changeType} in the target environment.`,
      changeType === 'added'
        ? `Confirm ${key} is required in the target environment.`
        : `Confirm removing ${key} from the target environment is intentional.`
    );
  }

  return finding(
    difference,
    'Informational',
    'value-changed',
    `${key} is ${JSON.stringify(sourceValue ?? null)} in the source and ${JSON.stringify(targetValue ?? null)} in the target.`,
    'Confirm this value is intended for the target environment.'
  );
}

export function applyDriftRules(differences, policy, environmentType) {
  const findings = [];

  for (const difference of differences) {
    const validation = validationFinding(difference, environmentType, policy);
    if (validation) {
      findings.push(validation);
      continue;
    }

    if (difference.changeType === 'unchanged') {
      continue;
    }

    findings.push(classification(difference, environmentType));
  }

  return findings;
}

export function summarizeSeverities(findings) {
  const summary = { Critical: 0, Warning: 0, Informational: 0, Expected: 0 };
  for (const item of findings) {
    if (summary[item.severity] !== undefined) summary[item.severity] += 1;
  }
  return summary;
}
