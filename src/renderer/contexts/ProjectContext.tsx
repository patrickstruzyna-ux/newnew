import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';

export interface Project {
  id: string;
  name: string;
  path: string;
  type: string;
  language: string;
  technologies: string[];
  size: number;
  fileCount: number;
  lastModified: Date;
  lastScanned: Date;
  active: boolean;
  description?: string;
  version?: string;
}

export interface ProjectFilter {
  type?: string;
  language?: string;
  technology?: string;
  searchTerm?: string;
  active?: boolean;
}

interface ProjectContextType {
  projects: Project[];
  selectedProject: Project | null;
  isLoading: boolean;
  error: string | null;
  filters: ProjectFilter;
  // Actions
  loadProjects: () => Promise<void>;
  selectProject: (project: Project | null) => void;
  scanDirectory: (path: string) => Promise<void>;
  updateProject: (id: string, updates: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  setFilters: (filters: ProjectFilter) => void;
  clearFilters: () => void;
  refreshProject: (id: string) => Promise<void>;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

export const useProjects = () => {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProjects must be used within a ProjectProvider');
  }
  return context;
};

interface ProjectProviderProps {
  children: ReactNode;
}

export const ProjectProvider: React.FC<ProjectProviderProps> = ({ children }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFiltersState] = useState<ProjectFilter>({});

  const loadProjects = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      if (window.electronAPI?.getProjects) {
        const loadedProjects = await window.electronAPI.getProjects();
        setProjects(loadedProjects || []);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const selectProject = useCallback((project: Project | null) => {
    setSelectedProject(project);
  }, []);

  const scanDirectory = useCallback(async (path: string) => {
    try {
      setIsLoading(true);
      setError(null);
      
      if (window.electronAPI?.scanDirectory) {
        await window.electronAPI.scanDirectory(path);
        // Reload projects after scanning
        await loadProjects();
      }
    } catch (err) {
      console.error('Failed to scan directory:', err);
      setError(err instanceof Error ? err.message : 'Failed to scan directory');
    } finally {
      setIsLoading(false);
    }
  }, [loadProjects]);

  const updateProject = useCallback(async (id: string, updates: Partial<Project>) => {
    try {
      setError(null);
      
      if (window.electronAPI?.updateProject) {
        await window.electronAPI.updateProject(id, updates);
        
        // Update local state
        setProjects(prev => prev.map(project => 
          project.id === id ? { ...project, ...updates } : project
        ));
        
        // Update selected project if it's the one being updated
        if (selectedProject?.id === id) {
          setSelectedProject(prev => prev ? { ...prev, ...updates } : null);
        }
      }
    } catch (err) {
      console.error('Failed to update project:', err);
      setError(err instanceof Error ? err.message : 'Failed to update project');
    }
  }, [selectedProject]);

  const deleteProject = useCallback(async (id: string) => {
    try {
      setError(null);
      
      if (window.electronAPI?.deleteProject) {
        await window.electronAPI.deleteProject(id);
        
        // Update local state
        setProjects(prev => prev.filter(project => project.id !== id));
        
        // Clear selection if deleted project was selected
        if (selectedProject?.id === id) {
          setSelectedProject(null);
        }
      }
    } catch (err) {
      console.error('Failed to delete project:', err);
      setError(err instanceof Error ? err.message : 'Failed to delete project');
    }
  }, [selectedProject]);

  const refreshProject = useCallback(async (id: string) => {
    try {
      setError(null);
      
      if (window.electronAPI?.refreshProject) {
        const updatedProject = await window.electronAPI.refreshProject(id);
        
        if (updatedProject) {
          setProjects(prev => prev.map(project => 
            project.id === id ? updatedProject : project
          ));
          
          if (selectedProject?.id === id) {
            setSelectedProject(updatedProject);
          }
        }
      }
    } catch (err) {
      console.error('Failed to refresh project:', err);
      setError(err instanceof Error ? err.message : 'Failed to refresh project');
    }
  }, [selectedProject]);

  const setFilters = useCallback((newFilters: ProjectFilter) => {
    setFiltersState(newFilters);
  }, []);

  const clearFilters = useCallback(() => {
    setFiltersState({});
  }, []);

  // Load projects on mount
  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const value: ProjectContextType = {
    projects,
    selectedProject,
    isLoading,
    error,
    filters,
    loadProjects,
    selectProject,
    scanDirectory,
    updateProject,
    deleteProject,
    setFilters,
    clearFilters,
    refreshProject,
  };

  return (
    <ProjectContext.Provider value={value}>
      {children}
    </ProjectContext.Provider>
  );
};

export default ProjectContext;