import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext.jsx';
import api from '../services/api.js';

const ProjectContext = createContext(null);

export function ProjectProvider({ children }) {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [current, setCurrent] = useState(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setProjects([]);
      setCurrent(null);
      return;
    }
    setLoading(true);
    try {
      const response = await api.get('/projects?limit=100');
      const data = response.data;
      // API returns { data: [...], page, limit, total }
      const projectList = data.data || [];
      setProjects(projectList);
      setCurrent((existing) => {
        if (!existing) return projectList[0] ?? null;
        const match = projectList.find((project) => String(project._id) === String(existing._id));
        return match ?? projectList[0] ?? null;
      });
    } catch (error) {
      console.error('Failed to load projects:', error);
      setProjects([]);
      setCurrent(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <ProjectContext.Provider value={{ projects, current, setCurrent, refresh, loading }}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (context === null) {
    // During hot reload or initial mount, return safe defaults
    console.warn('useProject called outside ProjectProvider, returning defaults');
    return {
      projects: [],
      current: null,
      setCurrent: () => {},
      refresh: async () => {},
      loading: false
    };
  }
  return context;
}
