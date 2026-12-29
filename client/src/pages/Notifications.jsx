import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import { useProject } from '../context/ProjectContext.jsx';
import { LoadingRow, EmptyState, Badge } from '../components/common/ui.jsx';
import { formatDate } from '../utils/format.js';

export default function Notifications() {
  const { projects } = useProject();
  const [reports, setReports] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (projects.length === 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all(
      projects.flatMap((project) => [
        api.get(`/drift/${project._id}`).catch(() => ({ data: { data: [] } })),
        api.get(`/deployments/${project._id}`).catch(() => ({ data: { data: [] } }))
      ])
    )
      .then((responses) => {
        const allReports = [];
        const allDeployments = [];
        responses.forEach((response, index) => {
          if (index % 2 === 0) allReports.push(...(response.data.data ?? []));
          else allDeployments.push(...(response.data.data ?? []));
        });
        setReports(allReports);
        setDeployments(allDeployments);
      })
      .finally(() => setLoading(false));
  }, [projects]);

  if (loading) return <LoadingRow label="Loading notifications" />;

  const criticalReports = reports.filter((report) => report.severitySummary?.critical > 0);
  const pendingApprovals = deployments.filter(
    (deployment) => deployment.status === 'Ready for Review' || deployment.status === 'Approved'
  );

  if (criticalReports.length === 0 && pendingApprovals.length === 0) {
    return (
      <EmptyState
        title="Nothing needs attention"
        description="Open Critical findings and pending approvals appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      <section className="surface p-3">
        <h2>
          {criticalReports.length} report{criticalReports.length === 1 ? '' : 's'} with open Critical
          findings
        </h2>
        <ul className="mt-2 divide-y divide-line">
          {criticalReports.map((report) => (
            <li key={report._id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[13px]">
              <span>
                <Badge tone="removed">Critical {report.severitySummary.critical}</Badge>
                <span className="ml-2">
                  Warning {report.severitySummary.warning} · {formatDate(report.createdAt)}
                </span>
              </span>
              <Link to="/drift" className="text-accent underline">
                Review drift
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="surface p-3">
        <h2>{pendingApprovals.length} release{pendingApprovals.length === 1 ? '' : 's'} waiting on approval</h2>
        <ul className="mt-2 divide-y divide-line">
          {pendingApprovals.map((deployment) => (
            <li key={deployment._id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[13px]">
              <span>
                {deployment.status} · readiness {deployment.readinessScore}
              </span>
              <Link to="/deployments" className="text-accent underline">
                Open
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
