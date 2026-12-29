import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import { useProject } from '../context/ProjectContext.jsx';
import { Button, LoadingRow, ErrorState, EmptyState, Badge } from '../components/common/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatValue } from '../utils/format.js';

export default function History() {
  const { projects, current } = useProject();
  const toast = useToast();

  const [environments, setEnvironments] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [environmentId, setEnvironmentId] = useState('');
  const [olderId, setOlderId] = useState('');
  const [newerId, setNewerId] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!current) return;
    api
      .get(`/environments/${current._id}`)
      .then((response) => {
        setEnvironments(response.data.data);
        if (response.data.data[0]) setEnvironmentId(String(response.data.data[0]._id));
      })
      .catch((err) => setError(err.message));
  }, [current]);

  useEffect(() => {
    if (!environmentId) return;
    api
      .get(`/snapshots/${environmentId}`)
      .then((response) => {
        setSnapshots(response.data.data);
        const list = response.data.data;
        if (list.length >= 2) {
          setOlderId(String(list[list.length - 1]._id));
          setNewerId(String(list[0]._id));
        }
      })
      .catch(() => setSnapshots([]));
  }, [environmentId]);

  async function doPreview() {
    if (!olderId) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.post('/deployments/rollback/preview', {
        environmentId,
        snapshotId: olderId
      });
      setPreview(response.data.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function doRestore() {
    setBusy(true);
    try {
      await api.post('/deployments/rollback', {
        environmentId,
        snapshotId: olderId,
        description: `Restored from v${preview?.rollbackSnapshot?.version ?? olderId} using the time machine.`
      });
      toast('Rollback snapshot created. History was not modified.');
      setConfirm(false);
      setPreview(null);
      const response = await api.get(`/snapshots/${environmentId}`);
      setSnapshots(response.data.data);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!projects.length) {
    return (
      <EmptyState
        title="No projects yet"
        description="Create a project with snapshots to use the time machine."
        action={
          <Link to="/projects" className="text-accent underline">
            Open Projects
          </Link>
        }
      />
    );
  }

  if (!current) return <LoadingRow />;

  return (
    <div className="space-y-4">
      <section className="surface p-3">
        <h2>Time machine</h2>
        <p className="mt-1 text-[13px] text-muted">
          Compare an older snapshot with a newer one, then restore the older values as a new
          snapshot version. History is never edited and no real infrastructure is touched.
        </p>

        <div className="mt-2 flex flex-wrap items-end gap-3">
          <div>
            <label className="text-[12px] text-muted" htmlFor="tm-environment">
              Environment
            </label>
            <select
              id="tm-environment"
              value={environmentId}
              onChange={(event) => setEnvironmentId(event.target.value)}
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
            <label className="text-[12px] text-muted" htmlFor="tm-older">
              Older snapshot
            </label>
            <select
              id="tm-older"
              value={olderId}
              onChange={(event) => setOlderId(event.target.value)}
              className="mt-1 block rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
            >
              {snapshots.map((snapshot) => (
                <option key={snapshot._id} value={String(snapshot._id)}>
                  v{snapshot.version}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[12px] text-muted" htmlFor="tm-newer">
              Newer snapshot
            </label>
            <select
              id="tm-newer"
              value={newerId}
              onChange={(event) => setNewerId(event.target.value)}
              className="mt-1 block rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
            >
              {snapshots.map((snapshot) => (
                <option key={snapshot._id} value={String(snapshot._id)}>
                  v{snapshot.version}
                </option>
              ))}
            </select>
          </div>

          <Button onClick={doPreview} disabled={busy || snapshots.length < 2}>
            Preview rollback
          </Button>
        </div>
      </section>

      {error ? <ErrorState message={error} onRetry={doPreview} /> : null}

      {preview ? (
        <>
          <section className="surface p-3">
            <h2>
              Restoring v{preview.rollbackSnapshot.version} over v{preview.currentSnapshot.version}
            </h2>
            <ul className="mt-2 flex flex-wrap gap-2 text-[12px]">
              <li className="bg-removed-soft px-1.5 py-0.5 text-removed">
                {preview.severitySummary.critical} Critical
              </li>
              <li className="bg-modified-soft px-1.5 py-0.5 text-modified">
                {preview.severitySummary.warning} Warning
              </li>
              <li className="bg-informational-soft px-1.5 py-0.5 text-muted">
                {preview.severitySummary.informational} Informational
              </li>
            </ul>
            <p className="mt-2 text-[13px]">Drift penalty {preview.riskScore}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px]">
              {preview.recommendations.map((recommendation) => (
                <li key={recommendation}>{recommendation}</li>
              ))}
            </ul>
          </section>

          <section className="surface p-3">
            <h2>What would change</h2>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-[12px]">
                <thead>
                  <tr>
                    <th scope="col" className="border-b border-line px-2 py-1 text-left font-medium">
                      Key
                    </th>
                    <th scope="col" className="border-b border-line px-2 py-1 text-left font-medium">
                      Current
                    </th>
                    <th scope="col" className="border-b border-line px-2 py-1 text-left font-medium">
                      After rollback
                    </th>
                    <th scope="col" className="border-b border-line px-2 py-1 text-left font-medium">
                      Change
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {preview.differences
                    .filter((difference) => difference.changeType !== 'unchanged')
                    .map((difference) => (
                      <tr key={difference.path}>
                        <td className="border-b border-line px-2 py-1">{difference.path}</td>
                        <td className="border-b border-line px-2 py-1">
                          {formatValue(difference.sourceValue)}
                        </td>
                        <td className="border-b border-line px-2 py-1">
                          {formatValue(difference.targetValue)}
                        </td>
                        <td className="border-b border-line px-2 py-1">{difference.changeType}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <Button
              variant="primary"
              className="mt-3"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              Confirm restore as new snapshot
            </Button>
          </section>

          {confirm ? (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-text/30 p-4" role="dialog" aria-modal="true">
              <div className="surface w-full max-w-md p-4">
                <h3>Restore v{preview.rollbackSnapshot.version}?</h3>
                <p className="mt-2 text-[13px] text-muted">
                  This creates a new snapshot version with the old values. Existing snapshots stay
                  unchanged.
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <Button onClick={() => setConfirm(false)}>Cancel</Button>
                  <Button variant="primary" onClick={doRestore} disabled={busy}>
                    Create snapshot
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyState
          title="No rollback preview yet"
          description="Pick an older and a newer snapshot, then choose Preview rollback."
        />
      )}
    </div>
  );
}
