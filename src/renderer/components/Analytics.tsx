import React, { useMemo } from 'react';

interface AnalyticsProps {
  projects: any[];
}

const Analytics: React.FC<AnalyticsProps> = ({ projects }) => {
  const analytics = useMemo(() => {
    const totalProjects = projects.length;
    const totalFiles = projects.reduce((sum, p) => sum + (p.fileCount || 0), 0);
    const totalSize = projects.reduce((sum, p) => sum + (p.totalSize || 0), 0);

    // Technology distribution
    const techCounts: Record<string, number> = {};
    projects.forEach(project => {
      if (project.technologies) {
        project.technologies.forEach((tech: string) => {
          techCounts[tech] = (techCounts[tech] || 0) + 1;
        });
      }
      // Fallback to project type
      if (!project.technologies || project.technologies.length === 0) {
        techCounts[project.type] = (techCounts[project.type] || 0) + 1;
      }
    });

    const topTechnologies = Object.entries(techCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10);

    // Project size distribution
    const sizeRanges = [
      { label: '< 1MB', min: 0, max: 1024 * 1024, count: 0 },
      { label: '1MB - 10MB', min: 1024 * 1024, max: 10 * 1024 * 1024, count: 0 },
      { label: '10MB - 100MB', min: 10 * 1024 * 1024, max: 100 * 1024 * 1024, count: 0 },
      { label: '100MB - 1GB', min: 100 * 1024 * 1024, max: 1024 * 1024 * 1024, count: 0 },
      { label: '> 1GB', min: 1024 * 1024 * 1024, max: Infinity, count: 0 }
    ];

    projects.forEach(project => {
      const size = project.totalSize || 0;
      const range = sizeRanges.find(r => size >= r.min && size < r.max);
      if (range) range.count++;
    });

    // Activity over time (last 30 days)
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const recentProjects = projects.filter(p => 
      new Date(p.lastModified) > thirtyDaysAgo
    );

    // Group by day
    const activityByDay: Record<string, number> = {};
    recentProjects.forEach(project => {
      const date = new Date(project.lastModified).toDateString();
      activityByDay[date] = (activityByDay[date] || 0) + 1;
    });

    return {
      totalProjects,
      totalFiles,
      totalSize,
      topTechnologies,
      sizeRanges,
      activityByDay,
      recentProjectsCount: recentProjects.length
    };
  }, [projects]);

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getProgressPercentage = (value: number, max: number): number => {
    return Math.min((value / max) * 100, 100);
  };

  return (
    <div className="main-content">
      <div className="main-header">
        <h1 className="main-title">Analytics</h1>
      </div>

      {/* Overview Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">{analytics.totalProjects}</div>
          <div className="stat-label">Total Projects</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{analytics.totalFiles.toLocaleString()}</div>
          <div className="stat-label">Total Files</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{formatFileSize(analytics.totalSize)}</div>
          <div className="stat-label">Total Size</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{analytics.recentProjectsCount}</div>
          <div className="stat-label">Active (30 days)</div>
        </div>
      </div>

      <div className="grid grid-2">
        {/* Technology Distribution */}
        <div className="card">
          <div className="card-header">
            <h3>Technology Distribution</h3>
          </div>
          <div className="card-body">
            {analytics.topTechnologies.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-description">
                  No technology data available.
                </div>
              </div>
            ) : (
              <div className="technology-chart">
                {analytics.topTechnologies.map(([tech, count], index) => {
                  const maxCount = analytics.topTechnologies[0][1];
                  const percentage = getProgressPercentage(count, maxCount);
                  
                  return (
                    <div key={tech} className="chart-bar" style={{ marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                        <span style={{ fontSize: '0.875rem' }}>{tech}</span>
                        <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                          {count} project{count !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <div style={{ 
                        height: '8px', 
                        background: 'var(--bg-secondary)', 
                        borderRadius: 'var(--radius-sm)',
                        overflow: 'hidden'
                      }}>
                        <div style={{
                          height: '100%',
                          width: `${percentage}%`,
                          background: `hsl(${(index * 36) % 360}, 70%, 50%)`,
                          transition: 'width 0.3s ease'
                        }}></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Project Size Distribution */}
        <div className="card">
          <div className="card-header">
            <h3>Project Size Distribution</h3>
          </div>
          <div className="card-body">
            <div className="size-chart">
              {analytics.sizeRanges.map((range, index) => {
                const maxCount = Math.max(...analytics.sizeRanges.map(r => r.count));
                const percentage = getProgressPercentage(range.count, maxCount);
                
                return (
                  <div key={range.label} className="chart-bar" style={{ marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                      <span style={{ fontSize: '0.875rem' }}>{range.label}</span>
                      <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                        {range.count} project{range.count !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <div style={{ 
                      height: '8px', 
                      background: 'var(--bg-secondary)', 
                      borderRadius: 'var(--radius-sm)',
                      overflow: 'hidden'
                    }}>
                      <div style={{
                        height: '100%',
                        width: `${percentage}%`,
                        background: 'var(--primary-color)',
                        transition: 'width 0.3s ease'
                      }}></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="card">
        <div className="card-header">
          <h3>Recent Activity (Last 30 Days)</h3>
        </div>
        <div className="card-body">
          {Object.keys(analytics.activityByDay).length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-description">
                No recent activity to display.
              </div>
            </div>
          ) : (
            <div className="activity-chart">
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', 
                gap: '1rem' 
              }}>
                {Object.entries(analytics.activityByDay)
                  .sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
                  .slice(-14) // Show last 14 days
                  .map(([date, count]) => (
                    <div key={date} className="activity-day" style={{ textAlign: 'center' }}>
                      <div style={{ 
                        fontSize: '1.5rem', 
                        fontWeight: 600, 
                        color: 'var(--primary-color)' 
                      }}>
                        {count}
                      </div>
                      <div style={{ 
                        fontSize: '0.75rem', 
                        color: 'var(--text-secondary)' 
                      }}>
                        {new Date(date).toLocaleDateString([], { 
                          month: 'short', 
                          day: 'numeric' 
                        })}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Project Health Summary */}
      <div className="card">
        <div className="card-header">
          <h3>Project Health Summary</h3>
        </div>
        <div className="card-body">
          <div className="grid grid-3">
            <div className="health-metric">
              <div className="health-value" style={{ color: 'var(--success-color)' }}>
                {projects.filter(p => p.status === 'active').length}
              </div>
              <div className="health-label">Active Projects</div>
            </div>
            <div className="health-metric">
              <div className="health-value" style={{ color: 'var(--warning-color)' }}>
                {projects.filter(p => {
                  const lastMod = new Date(p.lastModified);
                  const sixMonthsAgo = new Date();
                  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
                  return lastMod < sixMonthsAgo;
                }).length}
              </div>
              <div className="health-label">Stale Projects</div>
            </div>
            <div className="health-metric">
              <div className="health-value" style={{ color: 'var(--info-color)' }}>
                {projects.filter(p => p.dependencies && p.dependencies.length > 0).length}
              </div>
              <div className="health-label">With Dependencies</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Analytics;