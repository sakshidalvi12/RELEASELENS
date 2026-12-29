const SIGNIFICANCE = { Critical: 4, Warning: 3, Informational: 2, Expected: 1 };

export const SEVERITY_STYLE = {
  Critical: { text: 'text-removed', bg: 'bg-removed-soft', label: 'Critical' },
  Warning: { text: 'text-modified', bg: 'bg-modified-soft', label: 'Warning' },
  Informational: { text: 'text-muted', bg: 'bg-informational-soft', label: 'Info' },
  Expected: { text: 'text-muted', bg: 'bg-page', label: 'Expected' }
};

export const CHANGE_STYLE = {
  added: { text: 'text-added', bg: 'bg-added-soft', symbol: '+', label: 'Added' },
  removed: { text: 'text-removed', bg: 'bg-removed-soft', symbol: '−', label: 'Removed' },
  modified: { text: 'text-modified', bg: 'bg-modified-soft', symbol: '~', label: 'Modified' },
  unchanged: { text: 'text-muted', bg: 'bg-surface', symbol: '=', label: 'Unchanged' }
};

export function highestSeverity(findings) {
  let best = null;
  for (const finding of findings) {
    if (!best || SIGNIFICANCE[finding.severity] > SIGNIFICANCE[best.severity]) {
      best = finding;
    }
  }
  return best ? best.severity : null;
}

export function formatValue(value) {
  if (value === null || value === undefined) return '—';
  if (value && typeof value === 'object' && value.__masked) return '••••••';
  if (value && typeof value === 'object' && value.masked) return '••••••';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function bandStyle(band) {
  const map = {
    Ready: { text: 'text-added', bg: 'bg-added-soft' },
    'Needs Review': { text: 'text-modified', bg: 'bg-modified-soft' },
    'At Risk': { text: 'text-modified', bg: 'bg-modified-soft' },
    'Not Ready': { text: 'text-removed', bg: 'bg-removed-soft' }
  };
  return map[band] ?? { text: 'text-muted', bg: 'bg-informational-soft' };
}
