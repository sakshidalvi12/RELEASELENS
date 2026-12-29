import { useMemo, useState } from 'react';
import { formatValue } from '../../utils/format.js';

const SEVERITY_TINT = {
  Critical: 'bg-removed-soft',
  Warning: 'bg-modified-soft',
  Informational: 'bg-informational-soft',
  Expected: 'bg-page'
};

export default function DriftMatrix({ differences, sourceLabel = 'Source', targetLabel = 'Target', onRowSelect }) {
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const [selectedPath, setSelectedPath] = useState(null);

  const rows = useMemo(() => {
    if (!differencesOnly) return differences;
    return differences.filter((difference) => difference.changeType !== 'unchanged');
  }, [differences, differencesOnly]);

  const selected = useMemo(
    () => differences.find((difference) => difference.path === selectedPath) ?? null,
    [differences, selectedPath]
  );

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-[12px] text-muted">
          <input
            type="checkbox"
            checked={differencesOnly}
            onChange={(event) => setDifferencesOnly(event.target.checked)}
          />
          Differences only
        </label>
        <span className="text-[12px] text-muted">
          {rows.length} of {differences.length} keys shown
        </span>
      </div>

      <div className="surface overflow-x-auto">
        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-surface border-b border-r border-line px-2 py-1.5 text-left font-medium">
                Key
              </th>
              <th scope="col" className="sticky top-0 z-10 bg-surface border-b border-line px-2 py-1.5 text-left font-medium">
                {sourceLabel}
              </th>
              <th scope="col" className="sticky top-0 z-10 bg-surface border-b border-line px-2 py-1.5 text-left font-medium">
                {targetLabel}
              </th>
              <th scope="col" className="sticky top-0 z-10 bg-surface border-b border-line px-2 py-1.5 text-left font-medium">
                Change
              </th>
              <th scope="col" className="sticky top-0 z-10 bg-surface border-b border-line px-2 py-1.5 text-left font-medium">
                Severity
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((difference) => {
              const tint = SEVERITY_TINT[difference.severity] ?? 'bg-surface';
              const isSelected = selectedPath === difference.path;
              return (
                <tr
                  key={difference.path}
                  onClick={() => {
                    setSelectedPath(difference.path);
                    if (onRowSelect) onRowSelect(difference);
                  }}
                  className={`cursor-pointer border-b border-line last:border-b-0 hover:bg-page ${
                    isSelected ? 'outline outline-1 outline-accent' : ''
                  }`}
                >
                  <td className="mono sticky left-0 z-[5] border-r border-line bg-surface px-2 py-1.5">
                    {difference.path}
                  </td>
                  <td className={`px-2 py-1.5 ${difference.changeType === 'removed' ? 'bg-removed-soft' : ''}`}>
                    {formatValue(difference.sourceValue)}
                  </td>
                  <td className={`px-2 py-1.5 ${tint} ${difference.changeType === 'added' ? 'bg-added-soft' : ''}`}>
                    {formatValue(difference.targetValue)}
                  </td>
                  <td className="px-2 py-1.5">{difference.changeType}</td>
                  <td className={`px-2 py-1.5 ${tint}`}>
                    {difference.severity ?? '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="surface mt-3 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="mono text-[13px] font-medium">{selected.path}</span>
            <span className="text-[12px] text-muted">
              {selected.changeType} · {selected.severity ?? 'no severity'}
            </span>
          </div>
          <p className="mt-2 text-[13px]">{selected.reason ?? 'No rule fired for this key.'}</p>
          <p className="mt-1 text-[13px] text-muted">
            <span className="font-medium">Recommended action: </span>
            {selected.recommendation ?? 'None.'}
          </p>
        </div>
      ) : null}
    </div>
  );
}
