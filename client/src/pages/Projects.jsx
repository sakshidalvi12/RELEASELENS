import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import { useProject } from '../context/ProjectContext.jsx';
import { Button, EmptyState, ConfirmDialog, Badge } from '../components/common/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDate } from '../utils/format.js';

export default function Projects() {
  const { projects, current, setCurrent, refresh, loading } = useProject();
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [projectType, setProjectType] = useState('service');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await api.post('/projects', { name, description, projectType });
      await refresh();
      setCurrent(response.data.data);
      setName('');
      setDescription('');
      toast(`Project "${response.data.data.name}" created.`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      await api.delete(`/projects/${confirmDelete._id}`);
      toast(`Project "${confirmDelete.name}" deleted.`);
      setConfirmDelete(null);
      await refresh();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="surface p-3">
        <h2>Create a project</h2>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div>
            <label className="text-[12px] text-muted" htmlFor="project-name">
              Name
            </label>
            <input
              id="project-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 block rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
            />
          </div>
          <div>
            <label className="text-[12px] text-muted" htmlFor="project-type">
              Type
            </label>
            <select
              id="project-type"
              value={projectType}
              onChange={(event) => setProjectType(event.target.value)}
              className="mt-1 block rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
            >
              <option value="service">Service</option>
              <option value="web">Web</option>
              <option value="worker">Worker</option>
              <option value="library">Library</option>
              <option value="other">Other</option>
            </select>
          </div>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Create project'}
          </Button>
        </div>
        <label className="mt-3 block text-[12px] text-muted" htmlFor="project-description">
          Description
        </label>
        <textarea
          id="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={2}
          className="mt-1 w-full max-w-xl rounded-[4px] border border-line bg-surface px-2 py-1 text-[13px]"
        />
      </form>

      {projects.length === 0 ? (
        <EmptyState
          title="No projects"
          description="Create your first project to start tracking configuration drift."
        />
      ) : (
        <ul className="space-y-2">
          {projects.map((project) => (
            <li key={project._id} className="surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Link to={`/projects/${project._id}`} className="text-[14px] font-medium hover:underline">
                    {project.name}
                  </Link>
                  <span className="ml-2 text-[12px] text-muted">{project.projectType}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setCurrent(project);
                    }}
                  >
                    Select
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setConfirmDelete(project)}>
                    Delete
                  </Button>
                </div>
              </div>
              {project.description ? (
                <p className="mt-1 text-[13px] text-muted">{project.description}</p>
              ) : null}
              <p className="mt-1 text-[12px] text-muted">Created {formatDate(project.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete "${confirmDelete?.name}"?`}
        description="This deletes the project's environments, snapshots, drift reports and deployments. It cannot be undone."
        confirmLabel="Delete project"
        onConfirm={remove}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
