import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import { useProject } from '../context/ProjectContext.jsx';
import { Button, LoadingRow, ErrorState, EmptyState, Badge } from '../components/common/ui.jsx';
import DriftMatrix from '../components/drift/DriftMatrix.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function DriftDetection() {
  const { projects, current } = useProject();
  const toast = useToast();

  const [environments, setEnvironments] = useState([]);
  const [snapshots, setSnapshots] = useState({});
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!current) return;
    setError(null);
    api
      .get(`/environments/${current._id}`)
      .then((response) => setEnvironments(response.data.data))
      .catch((err) => setError(err.message));
  }, [current]);

  useEffect(() => {
    if (environments.length === 0) return;
    const source =
      environments.find((environment) => environment.type === 'staging') ?? environments[0];
    const target =
      environments.find((environment) => environment.type === 'production') ??
      environments[environments.length - 1];
    setSourceId(String(source._id));
    setTargetId(String(target._id));
  }, [environments]);

  useEffect(() => {
    for (const environment of environments) {
      api
        .get(`/snapshots/${environment._id}`)
        .then((response) =>
          setSnapshots((existing) => ({ ...existing, [environment._id]: response.data.data }))
        )
        .catch(() => {});
    }
  }, [environments]);

  async function compare() {
    if (!current || !sourceId || !targetId) return;
    const sourceSnapshot = (snapshots[sourceId] ?? [])[0];
    const targetSnapshot = (snapshots[targetId] ?? [])[0];
    if (!sourceSnapshot || !targetSnapshot) {
      toast('Both environments need a snapshot before comparing.', 'error');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await api.post('/comparisons', {
        sourceSnapshotId: sourceSnapshot._id,
        targetSnapshotId: targetSnapshot._id
      });
      setReport(response.data.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!projects.length) {
    return (
      <EmptyState
        title="No projects yet"
        description="Create a project with environments and snapshots to detect drift."
        action={
          <Link to="/projects" className="text-accent underline">
            Open Projects
          </Link>
        }
      />
    );
  }

  if (!current) return <LoadingRow />;

  const sourceEnvironment = environments.find((environment) => String(environment._id) === sourceId);
  const targetEnvironment = environments.find((environment) => String(environment._id) === targetId);
  const sourceSnapshots = snapshots[sourceId] ?? [];
  const targetSnapshots = snapshots[targetId] ?? [];

  return (
    <div className="space-y-4">
      <section className="surface p-3">
        <h2>Compare snapshots</h2>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <div>
            <label className="text-[12px] text-muted" htmlFor="source-environment">
              Source (reference)
            </label>
            <select
              id="source-environment"
              value={sourceId}
              onChange={(event) => setSourceId(event.target.value)}
              className="mt-1 block rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
            >
              {environments.map((environment) => (
                <option key={environment._id} value={String(environment._id)}>
                  {environment.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[12px] text-muted" htmlFor="target-environment">
              Target (release to)
            </label>
            <select
              id="target-environment"
              value={targetId}
              onChange={(event) => setTargetId(event.target.value)}
              className="mt-1 block rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
            >
              {environments.map((environment) => (
                <option key={environment._id} value={String(environment._id)}>
                  {environment.name}
                </option>
              ))}
            </select>
          </div>

          <Button variant="primary" onClick={compare} disabled={busy}>
            {busy ? 'Comparing…' : 'Compare'}
          </Button>
        </div>

        <p className="mt-2 text-[12px] text-muted">
          {sourceEnvironment ? sourceEnvironment.name : 'No source'} v
          {sourceSnapshots[0] ? sourceSnapshots[0].version : '—'} →{' '}
          {targetEnvironment ? targetEnvironment.name : 'No target'} v
          {targetSnapshots[0] ? targetSnapshots[0].version : '—'}
        </p>
      </section>

      {error ? <ErrorState message={error} onRetry={compare} /> : null}

      {report ? (
        <>
          <section className="surface p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2>
                {report.severitySummary.critical} Critical · {report.severitySummary.warning} Warning ·{' '}
                {report.severitySummary.informational} Informational ·{' '}
                {report.severitySummary.expected} Expected
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-[13px]">Drift penalty {report.riskScore}</span>
                <Badge tone={report.severitySummary.critical > 0 ? 'removed' : 'neutral'}>
                  {report.severitySummary.critical > 0 ? 'Blocks release' : 'No blockers'}
                </Badge>
              </div>
            </div>
            <ul className="mt-2 flex flex-wrap gap-2 text-[12px]">
              <li className="bg-added-soft px-1.5 py-0.5 text-added">+{report.counts.added} added</li>
              <li className="bg-removed-soft px-1.5 py-0.5 text-removed">
                −{report.counts.removed} removed
              </li>
              <li className="bg-modified-soft px-1.5 py-0.5 text-modified">
                ~{report.counts.modified} modified
              </li>
              <li className="bg-page px-1.5 py-0.5 text-muted">
                ={report.counts.unchanged} unchanged
              </li>
            </ul>
          </section>

          <DriftMatrix
            differences={report.differences}
            sourceLabel={sourceEnvironment?.name}
            targetLabel={targetEnvironment?.name}
          />

          <section className="surface p-3">
            <h2>Recommended actions</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px]">
              {report.recommendations.map((recommendation) => (
                <li key={recommendation}>{recommendation}</li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] text-muted">
              To approve a release, open{' '}
              <Link to="/deployments" className="text-accent underline">
                Deployments
              </Link>{' '}
              and work through the checklist there.
            </p>
          </section>
        </>
      ) : (
        <EmptyState
          title="No comparison yet"
          description="Pick a source and target environment, then choose Compare."
        />
      )}
    </div>
  );
}
