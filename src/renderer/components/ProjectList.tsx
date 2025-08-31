import React, { useState, useMemo } from 'react';

interface ProjectListProps {
  projects: any[];
}

const ProjectList: React.FC<ProjectListProps> = ({ projects }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const filteredAndSortedProjects = useMemo(() => {
    let filtered = projects.filter(project => {
      const matchesSearch = project.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           project.path.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = filterType === 'all' || project.type === filterType;
      
      return matchesSearch && matchesType;
    });

    // Sort projects
    filtered.sort((a, b) => {
      let aValue = a[sortBy];
      let bValue = b[sortBy];

      if (sortBy === 'lastModified' || sortBy === 'lastScanned') {
        aValue = new Date(aValue).getTime();
        bValue = new Date(bValue).getTime();
      }

      if (typeof aValue === 'string') {
        aValue = aValue.toLowerCase();
        bValue = bValue.toLowerCase();
      }

      const comparison = aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      return sortOrder === 'asc' ? comparison : -comparison;
    });

    return filtered;
  }, [projects, searchTerm, filterType, sortBy, sortOrder]);

  const projectTypes = useMemo(() => {
    const types = [...new Set(projects.map(p => p.type))];
    return types.sort();
  }, [projects]);

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatDate = (date: string | Date): string => {
    return new Date(date).toLocaleDateString();
  };

  const handleOpenProject = async (project: any) => {
    try {
      await window.electronAPI.file.openProject(project.path);
    } catch (error) {
      console.error('Failed to open project:', error);
    }
  };

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  return (
    <div className="main-content">
      <div className="main-header">
        <h1 className="main-title">Projects ({filteredAndSortedProjects.length})</h1>
        <div className="main-actions">
          <button 
            className="btn btn-primary"
            onClick={async () => {
              const directories = await window.electronAPI.dialog.selectDirectory();
              if (directories.length > 0) {
                await window.electronAPI.scanner.start(directories);
              }
            }}
          >
            🔍 Scan Projects
          </button>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="card">
        <div className="card-body">
          <div className="filters-row" style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search projects..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ flex: 1 }}
            />
            
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="all">All Types</option>
              {projectTypes.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>

            <select
              value={`${sortBy}-${sortOrder}`}
              onChange={(e) => {
                const [field, order] = e.target.value.split('-');
                setSortBy(field);
                setSortOrder(order as 'asc' | 'desc');
              }}
            >
              <option value="name-asc">Name (A-Z)</option>
              <option value="name-desc">Name (Z-A)</option>
              <option value="lastModified-desc">Recently Modified</option>
              <option value="lastModified-asc">Oldest Modified</option>
              <option value="fileCount-desc">Most Files</option>
              <option value="totalSize-desc">Largest Size</option>
            </select>
          </div>
        </div>
      </div>

      {/* Projects Table */}
      {filteredAndSortedProjects.length === 0 ? (
        <div className="card">
          <div className="card-body">
            <div className="empty-state">
              <div className="empty-state-title">
                {projects.length === 0 ? 'No Projects Found' : 'No Matching Projects'}
              </div>
              <div className="empty-state-description">
                {projects.length === 0 
                  ? 'Start by scanning your project directories.'
                  : 'Try adjusting your search or filter criteria.'
                }
              </div>
              {projects.length === 0 && (
                <button 
                  className="btn btn-primary"
                  onClick={async () => {
                    const directories = await window.electronAPI.dialog.selectDirectory();
                    if (directories.length > 0) {
                      await window.electronAPI.scanner.start(directories);
                    }
                  }}
                >
                  Scan Directories
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="card-body p-0">
            <div style={{ overflowX: 'auto' }}>
              <table className="projects-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <th 
                      style={{ padding: '1rem', textAlign: 'left', cursor: 'pointer' }}
                      onClick={() => handleSort('name')}
                    >
                      Name {sortBy === 'name' && (sortOrder === 'asc' ? '↑' : '↓')}
                    </th>
                    <th 
                      style={{ padding: '1rem', textAlign: 'left', cursor: 'pointer' }}
                      onClick={() => handleSort('type')}
                    >
                      Type {sortBy === 'type' && (sortOrder === 'asc' ? '↑' : '↓')}
                    </th>
                    <th style={{ padding: '1rem', textAlign: 'left' }}>Path</th>
                    <th 
                      style={{ padding: '1rem', textAlign: 'right', cursor: 'pointer' }}
                      onClick={() => handleSort('fileCount')}
                    >
                      Files {sortBy === 'fileCount' && (sortOrder === 'asc' ? '↑' : '↓')}
                    </th>
                    <th 
                      style={{ padding: '1rem', textAlign: 'right', cursor: 'pointer' }}
                      onClick={() => handleSort('totalSize')}
                    >
                      Size {sortBy === 'totalSize' && (sortOrder === 'asc' ? '↑' : '↓')}
                    </th>
                    <th 
                      style={{ padding: '1rem', textAlign: 'left', cursor: 'pointer' }}
                      onClick={() => handleSort('lastModified')}
                    >
                      Modified {sortBy === 'lastModified' && (sortOrder === 'asc' ? '↑' : '↓')}
                    </th>
                    <th style={{ padding: '1rem', textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAndSortedProjects.map((project, index) => (
                    <tr 
                      key={project.id || index}
                      style={{ 
                        borderBottom: '1px solid var(--border-light)',
                        cursor: 'pointer'
                      }}
                      onClick={() => handleOpenProject(project)}
                    >
                      <td style={{ padding: '1rem' }}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{project.name}</div>
                          {project.description && (
                            <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                              {project.description}
                            </div>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <span className={`badge badge-${project.type}`}>
                          {project.type}
                        </span>
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                        {project.path}
                      </td>
                      <td style={{ padding: '1rem', textAlign: 'right' }}>
                        {(project.fileCount || 0).toLocaleString()}
                      </td>
                      <td style={{ padding: '1rem', textAlign: 'right' }}>
                        {formatFileSize(project.totalSize || 0)}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        {formatDate(project.lastModified)}
                      </td>
                      <td style={{ padding: '1rem', textAlign: 'center' }}>
                        <button
                          className="btn btn-sm btn-outline-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProject(project);
                          }}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectList;