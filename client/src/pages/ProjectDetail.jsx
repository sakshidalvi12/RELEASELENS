import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api.js';
import { Button, LoadingRow, ErrorState, Badge } from '../components/common/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate } from '../utils/format.js';

export default function ProjectDetail() {
  const { id } = useParams();
  const toast = useToast();
  const [project, setProject] = useState(null);
  const [error, setError] = useState(null);
  const [requiredKeys, setRequiredKeys] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    try {
      const response = await api.get(`/projects/${id}`);
      setProject(response.data.data);
      setRequiredKeys(response.data.data.policy?.requiredKeys?.join(', ') ?? '');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  async function savePolicy() {
    setBusy(true);
    try {
      await api.put(`/projects/${id}/policy`, {
        requiredKeys: requiredKeys
          .split(',')
          .map((key) => key.trim())
          .filter(Boolean)
      });
      toast('Policy saved.');
      await load();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!project) return <LoadingRow />;

  return (
    <div className="space-y-4">
      <section className="surface p-3">
        <h2>{project.name}</h2>
        <p className="mt-1 text-[13px] text-muted">{project.description || 'No description.'}</p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4">
          <div>
            <dt className="text-[12px] text-muted">Type</dt>
            <dd>{project.projectType}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-muted">Environments</dt>
            <dd>{project.stats?.environmentCount ?? 0}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-muted">Snapshots</dt>
            <dd>{project.stats?.snapshotCount ?? 0}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-muted">Open Critical</dt>
            <dd>{project.stats?.openFindings?.critical ?? 0}</dd>
          </div>
        </dl>
      </section>

      <section className="surface p-3">
        <h2>Drift policy</h2>
        <p className="mt-1 text-[13px] text-muted">
          Required keys are checked in the target environment. A missing required key is Critical.
        </p>
        <label className="mt-2 block text-[12px] text-muted" htmlFor="required-keys">
          Required keys (comma separated)
        </label>
        <input
          id="required-keys"
          value={requiredKeys}
          onChange={(event) => setRequiredKeys(event.target.value)}
          className="mono mt-1 w-full max-w-xl rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px]"
        />

        <h3 className="mt-4">Rules</h3>
        {project.policy?.rules?.length ? (
          <ul className="mt-2 space-y-1 text-[13px]">
            {project.policy.rules.map((rule) => (
              <li key={`${rule.key}-${rule.environmentTypes?.join('-')}`}>
                <span className="mono">{rule.key}</span>
                {rule.mustEqual !== undefined ? (
                  <span>
                    {' '}
                    must equal <span className="mono">{JSON.stringify(rule.mustEqual)}</span>
                  </span>
                ) : null}
                {rule.minVersion ? <span> minimum version {rule.minVersion}</span> : null}
                <span className="text-muted"> in {rule.environmentTypes?.join(', ')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[13px] text-muted">No rules.</p>
        )}

        <Button variant="primary" className="mt-3" onClick={savePolicy} disabled={busy}>
          {busy ? 'Saving…' : 'Save policy'}
        </Button>
      </section>

      <section className="surface p-3">
        <h2>Environments</h2>
        <Link to="/environments" className="text-accent underline">
          Open environments
        </Link>
      </section>
    </div>
  );
}
