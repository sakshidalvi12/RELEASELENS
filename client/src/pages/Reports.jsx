import { useEffect, useState } from 'react';
import api from '../services/api.js';
import { useProject } from '../context/ProjectContext.jsx';
import { Button, LoadingRow, ErrorState, EmptyState } from '../components/common/ui.jsx';
import { formatDate, formatValue } from '../utils/format.js';

const REPORT_TYPES = [
  { value: 'comparison', label: 'Comparison' },
  { value: 'drift', label: 'Drift' },
  { value: 'readiness', label: 'Readiness' },
  { value: 'history', label: 'Deployment history' },
  { value: 'activity', label: 'Activity' }
];

export default function Reports() {
  const { current } = useProject();
  const [type, setType] = useState('comparison');
  const [rows, setRows] = useState([]);
  const [reportDetail, setReportDetail] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!current) return;
    setLoading(true);
    setError(null);
    api
      .get(`/reports/${current._id}?reportType=${type}`)
      .then((response) => setRows(response.data.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [current, type]);

  async function exportCsv() {
    const response = await api.get(`/reports/${current._id}?reportType=${type}&format=csv`, {
      responseType: 'text'
    });
    const blob = new Blob([response.data], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${current.name.replace(/\s+/g, '-').toLowerCase()}-${type}-report.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function printPdf() {
    window.print();
  }

  async function openDetail(row) {
    if (!row.reportId) return;
    try {
      const response = await api.get(`/reports/detail/${row.reportId}`);
      setReportDetail(response.data.data);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!current) return <LoadingRow />;

  return (
    <div className="space-y-4">
      <section className="surface p-3">
        <h2>Reports for {current.name}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="text-[12px] text-muted" htmlFor="report-type">
            Report
          </label>
          <select
            id="report-type"
            value={type}
            onChange={(event) => setType(event.target.value)}
            className="rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
          >
            {REPORT_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={exportCsv}>
            Export CSV
          </Button>
          <Button size="sm" onClick={printPdf}>
            Print / PDF
          </Button>
          <span className="text-[12px] text-muted">Generated {formatDate(new Date())}</span>
        </div>
      </section>

      {error ? <ErrorState message={error} /> : null}
      {loading ? <LoadingRow /> : null}

      {!loading && rows.length === 0 ? (
        <EmptyState
          title={`No ${REPORT_TYPES.find((option) => option.value === type)?.label.toLowerCase()} reports`}
          description="Reports appear after you compare snapshots or start a release."
        />
      ) : null}

      {!loading && rows.length > 0 ? (
        <section className="surface overflow-x-auto p-3">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr>
                {Object.keys(rows[0]).map((header) => (
                  <th
                    key={header}
                    scope="col"
                    className="border-b border-line px-2 py-1.5 text-left font-medium"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={row.reportId ?? row.deploymentId ?? index}
                  onClick={() => openDetail(row)}
                  className={`border-b border-line last:border-b-0 ${row.reportId ? 'cursor-pointer hover:bg-page' : ''}`}
                >
                  {Object.keys(row).map((key) => (
                    <td key={key} className="px-2 py-1.5">
                      {key === 'generatedAt' ? formatDate(row[key]) : formatValue(row[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {reportDetail ? (
        <section className="surface p-3">
          <h2>
            Drift report for {reportDetail.project?.name} ·{' '}
            {reportDetail.sourceEnvironment?.name ?? 'Source'} →{' '}
            {reportDetail.targetEnvironment?.name ?? 'Target'}
          </h2>
          <p className="mt-1 text-[12px] text-muted">
            v{reportDetail.sourceSnapshot?.version} → v{reportDetail.targetSnapshot?.version} ·{' '}
            {formatDate(reportDetail.generatedAt)}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2 text-[12px]">
            <li className="bg-removed-soft px-1.5 py-0.5 text-removed">
              {reportDetail.severitySummary.critical} Critical
            </li>
            <li className="bg-modified-soft px-1.5 py-0.5 text-modified">
              {reportDetail.severitySummary.warning} Warning
            </li>
            <li className="bg-informational-soft px-1.5 py-0.5 text-muted">
              {reportDetail.severitySummary.informational} Informational
            </li>
            <li className="bg-page px-1.5 py-0.5 text-muted">
              {reportDetail.severitySummary.expected} Expected
            </li>
          </ul>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px]">
            {reportDetail.recommendations.map((recommendation) => (
              <li key={recommendation}>{recommendation}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
