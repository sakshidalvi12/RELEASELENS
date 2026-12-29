import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useProject } from '../context/ProjectContext.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/projects', label: 'Projects' },
  { to: '/environments', label: 'Environments' },
  { to: '/drift', label: 'Drift Detection' },
  { to: '/deployments', label: 'Deployments' },
  { to: '/history', label: 'Deployment History' },
  { to: '/reports', label: 'Reports' }
];

export default function Layout({ children, breadcrumbs, actions, headerTitle }) {
  const { user, logout } = useAuth();
  const projectContext = useProject();
  const navigate = useNavigate();
  
  // Ensure projects is always an array
  const projects = Array.isArray(projectContext.projects) ? projectContext.projects : [];
  const current = projectContext.current;
  const setCurrent = projectContext.setCurrent;

  const navClass = ({ isActive }) =>
    `block rounded-[4px] px-3 py-1.5 text-[13px] ${
      isActive ? 'bg-accent-soft text-accent font-medium' : 'text-muted hover:bg-page hover:text-text'
    }`;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[190px_1fr]">
      <aside className="no-print border-b border-line bg-surface lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-2 border-b border-line px-3 py-3">
          <span className="flex h-5 w-5 items-center justify-center rounded-[3px] bg-accent text-[11px] font-semibold text-white">
            RL
          </span>
          <span className="text-[14px] font-semibold">ReleaseLens</span>
        </div>
        <nav className="flex flex-row flex-wrap gap-1 p-2 lg:flex-col" aria-label="Main">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="no-print sticky top-0 z-20 border-b border-line bg-surface px-4 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              {breadcrumbs ? <nav className="text-[12px] text-muted">{breadcrumbs}</nav> : null}
              {headerTitle ? <h1 className="text-[16px] font-semibold">{headerTitle}</h1> : null}
            </div>
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="project-selector">
                Project
              </label>
              <select
                id="project-selector"
                value={current ? String(current._id) : ''}
                onChange={(event) => {
                  const match = projects.find((project) => String(project._id) === event.target.value);
                  setCurrent(match ?? null);
                }}
                className="rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px]"
              >
                {projects.length === 0 ? <option value="">No projects</option> : null}
                {projects.map((project) => (
                  <option key={project._id} value={String(project._id)}>
                    {project.name}
                  </option>
                ))}
              </select>
              <Link
                to="/search"
                className="rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px] text-muted hover:bg-page"
              >
                Search
              </Link>
              <Link
                to="/notifications"
                className="rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px] text-muted hover:bg-page"
              >
                Notifications
              </Link>
              <Link
                to="/help"
                className="rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px] text-muted hover:bg-page"
              >
                Help
              </Link>
              <Link
                to="/settings"
                className="rounded-[4px] border border-line bg-surface px-2 py-1 text-[12px] text-muted hover:bg-page"
              >
                {user ? user.name : 'Account'}
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/login');
                }}
                className="rounded-[4px] px-2 py-1 text-[12px] text-muted hover:bg-page"
              >
                Sign out
              </button>
              {actions}
            </div>
          </div>
        </header>
        <main className="flex-1 px-4 py-4" id="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
