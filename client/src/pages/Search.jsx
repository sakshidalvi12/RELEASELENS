import { useEffect, useState } from 'react';
import api from '../services/api.js';
import { useProject } from '../context/ProjectContext.jsx';
import { LoadingRow, EmptyState } from '../components/common/ui.jsx';

export default function Search() {
  const { projects } = useProject();
  const [term, setTerm] = useState('');
  const [results, setResults] = useState({ projects: [], environments: [], keys: [] });
  const [busy, setBusy] = useState(false);

  async function runSearch() {
    if (!term.trim()) return;
    setBusy(true);
    try {
      const projectMatches = projects.filter((project) =>
        project.name.toLowerCase().includes(term.toLowerCase())
      );

      const environmentLists = await Promise.all(
        projects.map((project) =>
          api.get(`/environments/${project._id}`).catch(() => ({ data: { data: [] } }))
        )
      );
      const allEnvironments = environmentLists.flatMap((response) => response.data.data ?? []);
      const environmentMatches = allEnvironments.filter((environment) =>
        environment.name.toLowerCase().includes(term.toLowerCase())
      );

      const keyMatches = [];
      for (const environment of allEnvironments) {
        const snapshotResponse = await api
          .get(`/snapshots/${environment._id}`)
          .catch(() => ({ data: { data: [] } }));
        for (const snapshot of snapshotResponse.data.data ?? []) {
          for (const key of Object.keys(snapshot.configuration ?? {})) {
            if (key.toLowerCase().includes(term.toLowerCase())) {
              keyMatches.push({ key, environment: environment.name, version: snapshot.version });
            }
          }
        }
      }

      setResults({
        projects: projectMatches,
        environments: environmentMatches,
        keys: keyMatches.slice(0, 25)
      });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (term.trim()) runSearch();
    }, 400);
    return () => clearTimeout(timer);
  }, [term]);

  return (
    <div className="space-y-4">
      <section className="surface p-3">
        <label className="block text-[12px] text-muted" htmlFor="global-search">
          Search projects, environments and configuration keys
        </label>
        <input
          id="global-search"
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="e.g. RATE_LIMIT"
          className="mt-1 w-full max-w-md rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13px]"
        />
        {busy ? <p className="mt-2 text-[12px] text-muted">Searching…</p> : null}
      </section>

      {term.trim() === '' ? (
        <EmptyState title="Start typing to search" description="Results cover project names, environment names and configuration keys." />
      ) : (
        <>
          <section className="surface p-3">
            <h2>Projects ({results.projects.length})</h2>
            {results.projects.length === 0 ? (
              <p className="mt-1 text-[13px] text-muted">No matches.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-[13px]">
                {results.projects.map((project) => (
                  <li key={project._id}>{project.name}</li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface p-3">
            <h2>Environments ({results.environments.length})</h2>
            {results.environments.length === 0 ? (
              <p className="mt-1 text-[13px] text-muted">No matches.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-[13px]">
                {results.environments.map((environment) => (
                  <li key={environment._id}>
                    {environment.name} <span className="text-muted">({environment.type})</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface p-3">
            <h2>Configuration keys ({results.keys.length})</h2>
            {results.keys.length === 0 ? (
              <p className="mt-1 text-[13px] text-muted">No matches.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-[13px]">
                {results.keys.map((entry, index) => (
                  <li key={`${entry.key}-${entry.environment}-${index}`}>
                    <span className="mono">{entry.key}</span>
                    <span className="text-muted">
                      {' '}
                      in {entry.environment} v{entry.version}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
