import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import { useProject } from '../context/ProjectContext.jsx';
import { Button, LoadingRow, ErrorState, EmptyState, Badge } from '../components/common/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate, bandStyle } from '../utils/format.js';

const NEXT_ACTIONS = {
  Pending: [{ to: 'Ready for Review', label: 'Start review', primary: true }],
  'Ready for Review': [
    { to: 'Approved', label: 'Approve release', primary: true },
    { to: 'Pending', label: 'Send back', primary: false }
  ],
  Approved: [
    { to: 'Deployed', label: 'Mark Deployed', primary: true },
    { to: 'Failed', label: 'Mark Failed', primary: false },
    { to: 'Pending', label: 'Send back', primary: false }
  ],
  Deployed: [
    { to: 'Rolled Back', label: 'Roll back', primary: false },
    { to: 'Failed', label: 'Mark Failed', primary: false }
  ],
  Failed: [
    { to: 'Rolled Back', label: 'Roll back', primary: false },
    { to: 'Pending', label: 'Retry', primary: false }
  ],
  'Rolled Back': []
};

export default function Deployments() {
  const { projects, current } = useProject();
  const toast = useToast();

  const [deployments, setDeployments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);

  useEffect(() => {
    if (!current) return;
    setError(null);
    api
      .get(`/deployments/${current._id}`)
      .then((response) => {
        setDeployments(response.data.data);
        setSelectedId(response.data.data[0]?._id ?? null);
      })
      .catch((err) => setError(err.message));
  }, [current]);

  async function loadDetail(id) {
    if (!id) {
      setDetail(null);
      return;
    }
    try {
      const response = await api.get(`/deployments/detail/${id}`);
      setDetail(response.data.data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadDetail(selectedId);
  }, [selectedId]);

  async function refreshAll() {
    if (!current) return;
    const response = await api.get(`/deployments/${current._id}`);
    setDeployments(response.data.data);
    if (selectedId) await loadDetail(selectedId);
  }

  async function tickItem(item) {
    setBusy(true);
    try {
      await api.put(`/deployments/${selectedId}`, {
        checklistItemId: item.id,
        checklistItemCompleted: !item.completed
      });
      await refreshAll();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function addItem() {
    const title = window.prompt('Checklist item title');
    if (!title) return;
    setBusy(true);
    try {
      await api.put(`/deployments/${selectedId}`, { newChecklistItem: title });
      await refreshAll();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(to) {
    setBusy(true);
    try {
      await api.put(`/deployments/${selectedId}`, {
        status: to,
        overrideReason: overrideReason || undefined
      });
      toast(`Status changed to ${to}.`);
      setOverrideReason('');
      setConfirmAction(null);
      await refreshAll();
    } catch (err) {
      toast(err.message, 'error');
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  }

  if (!projects.length) {
    return (
      <EmptyState
        title="No projects yet"
        description="Create a project and a snapshot before starting a release."
        action={
          <Link to="/projects" className="text-accent underline">
            Open Projects
          </Link>
        }
      />
    );
  }

  if (!current) return <LoadingRow />;

  const actions = detail ? NEXT_ACTIONS[detail.status] ?? [] : [];
  const breakdown = detail?.scoreBreakdown ?? null;
  const band = bandStyle(breakdown?.band);

  const deductions = breakdown
    ? [
        { label: 'Critical findings', value: -breakdown.criticalDeduction },
        { label: 'Warnings', value: -breakdown.warningDeduction },
        { label: `Checklist (${breakdown.checklistCompleted}/${breakdown.checklistTotal} done)`, value: -breakdown.checklistDeduction }
      ]
    : [];

  return (
    <div className="space-y-4">
      {error ? <ErrorState message={error} onRetry={refreshAll} /> : null}

      {deployments.length === 0 ? (
        <EmptyState
          title="No deployments"
          description="A deployment is created when you start a release. Compare snapshots first, then approve here."
          action={
            <Link to="/drift" className="text-accent underline">
              Compare snapshots
            </Link>
          }
        />
      ) : (
        <section className="surface p-3">
          <h2>Releases for {current.name}</h2>
          <ul className="mt-2 divide-y divide-line">
            {deployments.map((deployment) => (
              <li key={deployment._id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(deployment._id)}
                  className={`flex w-full flex-wrap items-center justify-between gap-2 px-2 py-2 text-left text-[13px] hover:bg-page ${
                    String(selectedId) === String(deployment._id) ? 'bg-accent-soft' : ''
                  }`}
                >
                  <span>
                    {deployment.status}
                    {deployment.stale ? (
                      <span className="ml-2 text-[11px] text-modified">Stale: newer snapshot exists</span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-2">
                    <span>Readiness {deployment.readinessScore}</span>
                    <span className="text-[12px] text-muted">{formatDate(deployment.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {detail ? (
        <>
          <section className="surface p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2>
                {detail.sourceEnvironment?.name ?? 'Source'} →{' '}
                {detail.targetEnvironment?.name ?? 'Target'}
              </h2>
              <Badge tone={detail.status === 'Failed' ? 'removed' : detail.status === 'Deployed' ? 'added' : 'neutral'}>
                {detail.status}
              </Badge>
            </div>

            {detail.stale ? (
              <p className="mt-1 text-[13px] text-modified">
                A newer snapshot exists for {detail.targetEnvironment?.name}. Re-evaluate before
                approving.
              </p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[28px] font-semibold leading-none">{detail.readinessScore}</p>
                <span className={`mt-1 inline-flex rounded-[3px] px-1.5 py-0.5 text-[11px] font-medium ${band.text} ${band.bg}`}>
                  {breakdown?.band ?? 'No band'}
                </span>
              </div>

              <dl className="flex flex-wrap gap-x-6 gap-y-1 text-[12px]">
                <div>
                  <dt className="text-muted">Start</dt>
                  <dd>{breakdown?.start ?? 100}</dd>
                </div>
                {deductions.map((item) => (
                  <div key={item.label}>
                    <dt className="text-muted">{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {breakdown?.criticalCapApplied ? (
              <p className="mt-2 text-[12px] text-removed">
                Score capped at 49 because a Critical finding is present.
              </p>
            ) : null}
          </section>

          <section className="surface p-3">
            <h2>Checklist</h2>
            <p className="mt-1 text-[12px] text-muted">
              {detail.checklist.filter((item) => item.completed).length} of {detail.checklist.length} complete.
              The approval item is ticked by Approve and does not block it.
            </p>
            <ul className="mt-2 divide-y divide-line">
              {detail.checklist.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[13px]">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      disabled={item.kind === 'auto' || busy}
                      onChange={() => tickItem(item)}
                    />
                    <span>{item.title}</span>
                    {item.kind === 'auto' ? (
                      <span className="text-[11px] text-muted">(set by findings)</span>
                    ) : null}
                  </label>
                  <span className="text-[11px] text-muted">
                    {item.completedAt ? formatDate(item.completedAt) : 'Not done'}
                  </span>
                </li>
              ))}
            </ul>
            <Button size="sm" className="mt-2" onClick={addItem} disabled={busy}>
              Add checklist item
            </Button>
          </section>

          <section className="surface p-3">
            <h2>Change status</h2>
            <p className="mt-1 text-[12px] text-muted">
              Current status: {detail.status}. Only the transitions below are allowed.
            </p>

            {detail.driftReport?.severitySummary?.warning > 0 ? (
              <div className="mt-2">
                <label className="block text-[12px] text-muted" htmlFor="override-reason">
                  Override reason (required to approve with {detail.driftReport.severitySummary.warning}{' '}
                  warnings)
                </label>
                <textarea
                  id="override-reason"
                  rows={2}
                  value={overrideReason}
                  onChange={(event) => setOverrideReason(event.target.value)}
                  className="mt-1 w-full max-w-xl rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
                />
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-2">
              {actions.map((action) => (
                <Button
                  key={`${action.to}-${action.label}`}
                  variant={action.primary ? 'primary' : 'secondary'}
                  disabled={busy}
                  onClick={() => setConfirmAction(action)}
                >
                  {action.label}
                </Button>
              ))}
              {actions.length === 0 ? <p className="text-[13px] text-muted">No further transitions.</p> : null}
            </div>
          </section>
        </>
      ) : null}

      {confirmAction ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-text/30 p-4" role="dialog" aria-modal="true">
          <div className="surface w-full max-w-md p-4">
            <h3>{confirmAction.label}?</h3>
            <p className="mt-2 text-[13px] text-muted">
              Status changes from {detail?.status} to {confirmAction.to}. This is recorded with your
              account and the time.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button onClick={() => setConfirmAction(null)}>Cancel</Button>
              <Button variant={confirmAction.primary ? 'primary' : 'secondary'} onClick={() => changeStatus(confirmAction.to)} disabled={busy}>
                {confirmAction.label}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
