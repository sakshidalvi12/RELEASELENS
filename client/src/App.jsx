import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ProjectProvider } from './context/ProjectContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Projects from './pages/Projects.jsx';
import ProjectDetail from './pages/ProjectDetail.jsx';
import Environments from './pages/Environments.jsx';
import DriftDetection from './pages/DriftDetection.jsx';
import Deployments from './pages/Deployments.jsx';
import History from './pages/History.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Help from './pages/Help.jsx';
import Notifications from './pages/Notifications.jsx';
import Search from './pages/Search.jsx';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="p-4 text-[13px] text-muted" role="status">
        Checking your session…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function Shell({ children, breadcrumbs, headerTitle }) {
  return (
    <AppLayout breadcrumbs={breadcrumbs} headerTitle={headerTitle}>
      {children}
    </AppLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ProjectProvider>
          <ToastProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />

              <Route
                path="/"
                element={
                  <Protected>
                    <Shell headerTitle="Dashboard">
                      <Dashboard />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/projects"
                element={
                  <Protected>
                    <Shell headerTitle="Projects">
                      <Projects />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/projects/:id"
                element={
                  <Protected>
                    <Shell headerTitle="Project detail">
                      <ProjectDetail />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/environments"
                element={
                  <Protected>
                    <Shell headerTitle="Configuration Explorer">
                      <Environments />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/drift"
                element={
                  <Protected>
                    <Shell headerTitle="Drift Detection">
                      <DriftDetection />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/deployments"
                element={
                  <Protected>
                    <Shell headerTitle="Deployments">
                      <Deployments />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/history"
                element={
                  <Protected>
                    <Shell headerTitle="Deployment History">
                      <History />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/reports"
                element={
                  <Protected>
                    <Shell headerTitle="Reports">
                      <Reports />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/settings"
                element={
                  <Protected>
                    <Shell headerTitle="Settings">
                      <Settings />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/notifications"
                element={
                  <Protected>
                    <Shell headerTitle="Notifications">
                      <Notifications />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/search"
                element={
                  <Protected>
                    <Shell headerTitle="Search">
                      <Search />
                    </Shell>
                  </Protected>
                }
              />
              <Route
                path="/help"
                element={
                  <Shell headerTitle="Help">
                    <Help />
                  </Shell>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ToastProvider>
        </ProjectProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
