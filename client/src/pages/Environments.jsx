import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../services/api.js';
import { useProject } from '../context/ProjectContext.jsx';
import { Button, LoadingRow, ErrorState, EmptyState, ConfirmDialog, Badge } from '../components/common/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, formatValue } from '../utils/format.js';

export default function Environments() {
  const { projects, current } = useProject();
  const toast = useToast();
  const params = useParams();

  const [environments, setEnvironments] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [type, setType] = useState('staging');
  const [jsonText, setJsonText] = useState('{\n  "NODE_ENV": "staging"\n}');
  const [kvRows, setKvRows] = useState([{ key: 'NODE_ENV', type: 'string', value: 'staging' }]);
  const [editorMode, setEditorMode] = useState('json');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  useEffect(() => {
    if (!current) return;
    setError(null);
    api
      .get(`/environments/${current._id}`)
      .then((response) => {
        setEnvironments(response.data.data);
        const preselected = params.environmentId
          ? response.data.data.find((environment) => String(environment._id) === params.environmentId)
          : null;
        setSelected(preselected ?? response.data.data[0] ?? null);
      })
      .catch((err) => setError(err.message));
  }, [current, params.environmentId]);

  useEffect(() => {
    if (!selected) {
      setSnapshots([]);
      return;
    }
    api
      .get(`/snapshots/${selected._id}`)
      .then((response) => setSnapshots(response.data.data))
      .catch(() => setSnapshots([]));
  }, [selected]);

  async function createEnvironment(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post('/environments', {
        projectId: current._id,
        name,
        type,
        description
      });
      toast(`Environment "${name}" created.`);
      setName('');
      setDescription('');
      const response = await api.get(`/environments/${current._id}`);
      setEnvironments(response.data.data);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function parsedConfiguration() {
    if (editorMode === 'json') {
      try {
        return { ok: true, value: JSON.parse(jsonText) };
      } catch {
        return { ok: false, message: 'The JSON editor does not contain valid JSON.' };
      }
    }
    const value = {};
    for (const row of kvRows) {
      if (!row.key.trim()) continue;
      if (row.type === 'number') value[row.key] = Number(row.value);
      else if (row.type === 'boolean') value[row.key] = row.value === 'true';
      else if (row.type === 'null') value[row.key] = null;
      else value[row.key] = row.value;
    }
    return { ok: true, value };
  }

  async function saveSnapshot() {
    if (!selected) return;
    const parsed = parsedConfiguration();
    if (!parsed.ok) {
      toast(parsed.message, 'error');
      return;
    }
    setBusy(true);
    try {
      const response = await api.post('/snapshots', {
        environmentId: selected._id,
        configuration: parsed.value,
        description
      });
      toast(`Snapshot v${response.data.data.version} saved.`);
      setDescription('');
      const refreshed = await api.get(`/snapshots/${selected._id}`);
      setSnapshots(refreshed.data.data);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function removeEnvironment() {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      await api.delete(`/environments/${confirmDelete._id}`);
      toast(`Environment "${confirmDelete.name}" deleted.`);
      setConfirmDelete(null);
      setSelected(null);
      const response = await api.get(`/environments/${current._id}`);
      setEnvironments(response.data.data);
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
        description="Create a project before adding environments."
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
      <form onSubmit={createEnvironment} className="surface p-3">
        <h2>Create an environment</h2>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div>
            <label className="text-[12px] text-muted" htmlFor="env-name">
              Name
            </label>
            <input
              id="env-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 block rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
            />
          </div>
          <div>
            <label className="text-[12px] text-muted" htmlFor="env-type">
              Type
            </label>
            <select
              id="env-type"
              value={type}
              onChange={(event) => setType(event.target.value)}
              className="mt-1 block rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
            >
              <option value="development">Development</option>
              <option value="staging">Staging</option>
              <option value="production">Production</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <Button type="submit" variant="primary" disabled={busy}>
            Create environment
          </Button>
        </div>
      </form>

      {error ? <ErrorState message={error} /> : null}

      {environments.length === 0 ? (
        <EmptyState
          title="No environments"
          description="Add Development, Staging and Production to start comparing configurations."
        />
      ) : (
        <section className="surface p-3">
          <h2>Configuration Explorer</h2>
          <div className="mt-2 flex flex-wrap gap-1">
            {environments.map((environment) => (
              <button
                key={environment._id}
                type="button"
                onClick={() => setSelected(environment)}
                className={`rounded-[4px] border px-2 py-1 text-[13px] ${
                  selected && String(selected._id) === String(environment._id)
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line bg-surface text-muted hover:bg-page'
                }`}
              >
                {environment.name}
                <span className="ml-1 text-[11px]">v{environment.snapshotCount}</span>
              </button>
            ))}
          </div>

          {selected ? (
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              <div>
                <h3>
                  Snapshots for {selected.name}
                  <span className="ml-2 text-[12px] font-normal text-muted">{selected.type}</span>
                </h3>
                {snapshots.length === 0 ? (
                  <p className="mt-2 text-[13px] text-muted">No snapshots yet.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-line border border-line">
                    {snapshots.map((snapshot) => (
                      <li key={snapshot._id} className="px-2 py-1.5">
                        <div className="flex items-center justify-between">
                          <span className="mono">v{snapshot.version}</span>
                          <span className="text-[11px] text-muted">{formatDate(snapshot.createdAt)}</span>
                        </div>
                        <p className="text-[12px] text-muted">{snapshot.description || 'No description.'}</p>
                        <div className="mono mt-1 max-h-32 overflow-auto bg-page p-2 text-[11px]">
                          {Object.entries(snapshot.configuration ?? {}).map(([key, value]) => (
                            <div key={key}>
                              {key}: {formatValue(value)}
                            </div>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3>New snapshot</h3>
                <div className="mt-1 flex gap-1">
                  <Button size="sm" variant={editorMode === 'json' ? 'primary' : 'secondary'} onClick={() => setEditorMode('json')}>
                    JSON editor
                  </Button>
                  <Button size="sm" variant={editorMode === 'kv' ? 'primary' : 'secondary'} onClick={() => setEditorMode('kv')}>
                    Key-value editor
                  </Button>
                </div>

                {editorMode === 'json' ? (
                  <textarea
                    aria-label="Configuration JSON"
                    value={jsonText}
                    onChange={(event) => setJsonText(event.target.value)}
                    rows={12}
                    className="mono mt-2 w-full rounded-[4px] border border-line bg-page p-2 text-[12px]"
                  />
                ) : (
                  <div className="mt-2 space-y-1">
                    {kvRows.map((row, index) => (
                      <div key={index} className="flex gap-1">
                        <input
                          aria-label="Key"
                          value={row.key}
                          onChange={(event) => {
                            const next = [...kvRows];
                            next[index] = { ...row, key: event.target.value };
                            setKvRows(next);
                          }}
                          className="mono flex-1 rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px]"
                        />
                        <select
                          aria-label="Value type"
                          value={row.type}
                          onChange={(event) => {
                            const next = [...kvRows];
                            next[index] = { ...row, type: event.target.value };
                            setKvRows(next);
                          }}
                          className="rounded-[4px] border border-line bg-surface px-1 py-1 text-[12px]"
                        >
                          <option value="string">string</option>
                          <option value="number">number</option>
                          <option value="boolean">boolean</option>
                          <option value="null">null</option>
                        </select>
                        <input
                          aria-label="Value"
                          disabled={row.type === 'null'}
                          value={row.value}
                          onChange={(event) => {
                            const next = [...kvRows];
                            next[index] = { ...row, value: event.target.value };
                            setKvRows(next);
                          }}
                          className="flex-1 rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px]"
                        />
                      </div>
                    ))}
                    <Button size="sm" onClick={() => setKvRows([...kvRows, { key: '', type: 'string', value: '' }])}>
                      Add row
                    </Button>
                  </div>
                )}

                <label className="mt-2 block text-[12px] text-muted" htmlFor="snapshot-description">
                  Description
                </label>
                <input
                  id="snapshot-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="mt-1 w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
                />

                <Button variant="primary" className="mt-2" onClick={saveSnapshot} disabled={busy}>
                  {busy ? 'Saving…' : 'Save snapshot'}
                </Button>

                <Button variant="danger" size="sm" className="ml-2 mt-2" onClick={() => setConfirmDelete(selected)}>
                  Delete {selected.name}
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete "${confirmDelete?.name}"?`}
        description="Snapshots in this environment are deleted too. Deployments must be removed first."
        confirmLabel="Delete environment"
        onConfirm={removeEnvironment}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
