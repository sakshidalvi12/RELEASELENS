import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import { LoadingRow, ErrorState, Badge } from '../components/common/ui.jsx';
import { formatDate } from '../utils/format.js';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [activity, setActivity] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    setError(null);
    try {
      const [overviewRes, activityRes, analyticsRes] = await Promise.all([
        api.get('/dashboard/overview'),
        api.get('/dashboard/activity'),
        api.get('/dashboard/analytics')
      ]);
      setData(overviewRes.data.data);
      setActivity(activityRes.data.data);
      setAnalytics(analyticsRes.data.data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <LoadingRow label="Loading the dashboard" />;

  const totals = [
    { label: 'Projects', value: data.projects, to: '/projects' },
    { label: 'Environments', value: data.environments, to: '/environments' },
    { label: 'Snapshots', value: data.snapshots, to: '/environments' },
    { label: 'Open Critical', value: data.openFindings.critical, tone: 'removed' },
    { label: 'Open Warning', value: data.openFindings.warning, tone: 'modified' },
    { label: 'Active releases', value: data.activeDeployments, to: '/deployments' }
  ];

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
        {totals.map((item) => (
          <div key={item.label} className="bg-surface px-3 py-2">
            <dt className="text-[11px] text-muted">{item.label}</dt>
            <dd className="text-[18px] font-semibold">
              {item.to ? (
                <Link to={item.to} className="hover:underline">
                  {item.value}
                </Link>
              ) : (
                <span className={item.tone === 'removed' ? 'text-removed' : item.tone === 'modified' ? 'text-modified' : ''}>
                  {item.value}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      <section className="surface p-3">
        <h2>Average readiness</h2>
        {data.averageReadiness === null ? (
          <p className="mt-1 text-[13px] text-muted">
            No releases yet. Start one to see an average readiness score.
          </p>
        ) : (
          <p className="mt-1 text-[24px] font-semibold">{data.averageReadiness}</p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="surface p-3">
          <h2>Environment health</h2>
          {analytics.environmentHealth.length === 0 ? (
            <p className="mt-2 text-[13px] text-muted">Create an environment to see its health.</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {analytics.environmentHealth.map((environment) => (
                <li key={environment.environmentId} className="flex items-center justify-between text-[13px]">
                  <span>
                    {environment.name} <span className="text-muted">({environment.type})</span>
                  </span>
                  <Badge tone={environment.band === 'Ready' ? 'added' : environment.band === 'Not Ready' ? 'removed' : 'neutral'}>
                    {environment.band}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="surface p-3">
          <h2>Project risk</h2>
          {analytics.projectRisk.length === 0 ? (
            <p className="mt-2 text-[13px] text-muted">Create a project to see its risk.</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {analytics.projectRisk.map((project) => (
                <li key={project.projectId} className="flex items-center justify-between text-[13px]">
                  <Link to={`/projects/${project.projectId}`} className="hover:underline">
                    {project.name}
                  </Link>
                  <span className="text-[13px]">
                    {project.averageReadiness === null ? 'No releases yet' : project.averageReadiness}{' '}
                    <span className="text-muted">{project.band}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="surface p-3">
        <h2>Recent activity</h2>
        {activity.length === 0 ? (
          <p className="mt-2 text-[13px] text-muted">Nothing has happened yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {activity.slice(0, 8).map((log) => (
              <li key={log._id} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5 text-[13px]">
                <span>{log.description}</span>
                <span className="text-[12px] text-muted">{formatDate(log.timestamp)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
