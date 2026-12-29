export const MASKED_PLACEHOLDER = '••••••';

export const SENSITIVE_KEY_PATTERN =
  /(secret|password|passwd|token|api[_-]?key|apikey|private[_-]?key|credential|connection[_-]?string|database[_-]?url)/i;

export function isSensitiveKey(key) {
  return SENSITIVE_KEY_PATTERN.test(String(key));
}

export function isMaskedValue(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    value.__masked === true &&
    typeof value.fingerprint === 'string' &&
    typeof value.algorithm === 'string'
  );
}

export function maskDisplay() {
  return MASKED_PLACEHOLDER;
}

export function displayValue(value) {
  if (isMaskedValue(value)) return MASKED_PLACEHOLDER;
  if (value === undefined) return '(not set)';
  if (value === null) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
