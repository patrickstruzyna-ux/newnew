import React, { useState, useEffect } from 'react';
import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';

// Import components
import Dashboard from './components/Dashboard';
import ProjectList from './components/ProjectList';
import VoiceInteraction from './components/VoiceInteraction';
import Settings from './components/Settings';
import { PrivacySettings } from './components/settings/PrivacySettings';
import Analytics from './components/Analytics';
import Navigation from './components/Navigation';
import { LoadingSpinner } from './components/ui/LoadingSpinner';
import { ErrorFallback } from './components/ui/ErrorFallback';
import { NotificationProvider } from './contexts/NotificationContext';
import { VoiceProvider } from './contexts/VoiceContext';
import { ConfigProvider } from './contexts/ConfigContext';
import { ProjectProvider } from './contexts/ProjectContext';

// Import styles
import './styles/globals.css';
import './styles/components.css';

/**
 * Main Application Component
 * Root component that sets up routing, contexts, and global state management
 */
const App: React.FC = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentRoute, setCurrentRoute] = useState<string>('dashboard');

  useEffect(() => {
    initializeApp();
    setupMenuHandlers();
  }, []);

  /**
   * Initialize the application
   */
  const initializeApp = async () => {
    try {
      setIsLoading(true);
      
      // Check if electron API is available
      if (!window.electronAPI) {
        throw new Error('Electron API not available. Please run in Electron environment.');
      }

      // Load initial configuration
      await window.electronAPI.getConfig();
      
      // Load initial projects
      await window.electronAPI.getProjects();
      
      setIsLoading(false);
      console.log('Application initialized successfully');
    } catch (err) {
      console.error('Failed to initialize application:', err);
      setError(err instanceof Error ? err.message : 'Unknown initialization error');
      setIsLoading(false);
    }
  };

  /**
   * Setup menu event handlers
   */
  const setupMenuHandlers = () => {
    // Navigation handlers
    const removeNavigateListener = window.electronAPI.onMenuNavigate((route: string) => {
      setCurrentRoute(route);
    });

    // Voice handlers
    const removeStartVoiceListener = window.electronAPI.onMenuStartVoice(() => {
      // Handle start voice from menu
      console.log('Start voice command from menu');
    });

    const removeStopVoiceListener = window.electronAPI.onMenuStopVoice(() => {
      // Handle stop voice from menu
      console.log('Stop voice command from menu');
    });

    // Settings handlers
    const removePreferencesListener = window.electronAPI.onMenuOpenPreferences(() => {
      setCurrentRoute('settings');
    });

    const removeVoiceSettingsListener = window.electronAPI.onMenuVoiceSettings(() => {
      setCurrentRoute('settings');
    });

    const removePrivacySettingsListener = window.electronAPI.onMenuPrivacySettings(() => {
      setCurrentRoute('privacy-settings');
    });

    // Scan handlers
    const removeScanProjectsListener = window.electronAPI.onMenuScanProjects(() => {
      // Handle scan projects from menu
      console.log('Scan projects command from menu');
    });

    const removeOpenFolderListener = window.electronAPI.onMenuOpenFolder((folderPath: string) => {
      // Handle open folder from menu
      console.log('Open folder command from menu:', folderPath);
    });

    // Performance handlers
    const removePerformanceMonitorListener = window.electronAPI.onMenuPerformanceMonitor(() => {
      setCurrentRoute('analytics');
    });

    const removeMemoryOptimizedListener = window.electronAPI.onMenuMemoryOptimized((result: any) => {
      console.log('Memory optimization completed:', result);
    });

    // Data handlers
    const removeExportDataListener = window.electronAPI.onMenuExportData(() => {
      // Handle export data from menu
      console.log('Export data command from menu');
    });

    const removeImportDataListener = window.electronAPI.onMenuImportData(() => {
      // Handle import data from menu
      console.log('Import data command from menu');
    });

    // Help handlers
    const removeVoiceCommandsListener = window.electronAPI.onMenuVoiceCommands(() => {
      // Show voice commands help
      console.log('Show voice commands help');
    });

    const removeShortcutsListener = window.electronAPI.onMenuShortcuts(() => {
      // Show keyboard shortcuts
      console.log('Show keyboard shortcuts');
    });

    const removeAboutListener = window.electronAPI.onMenuAbout(() => {
      // Show about dialog
      console.log('Show about dialog');
    });

    // Cleanup function
    return () => {
      removeNavigateListener();
      removeStartVoiceListener();
      removeStopVoiceListener();
      removePreferencesListener();
      removeVoiceSettingsListener();
      removePrivacySettingsListener();
      removeScanProjectsListener();
      removeOpenFolderListener();
      removePerformanceMonitorListener();
      removeMemoryOptimizedListener();
      removeExportDataListener();
      removeImportDataListener();
      removeVoiceCommandsListener();
      removeShortcutsListener();
      removeAboutListener();
    };
  };

  /**
   * Handle application errors
   */
  const handleError = (error: Error, errorInfo: any) => {
    console.error('Application error:', error, errorInfo);
    setError(error.message);
  };

  /**
   * Retry initialization
   */
  const retryInitialization = () => {
    setError(null);
    initializeApp();
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="text-center">
          <LoadingSpinner size="large" />
          <p className="mt-4 text-lg text-gray-600">Initializing Project Inventory Voice App...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <ErrorFallback 
          error={new Error(error)} 
          resetErrorBoundary={retryInitialization}
        />
      </div>
    );
  }

  return (
    <ErrorBoundary FallbackComponent={ErrorFallback} onError={handleError}>
      <NotificationProvider>
        <ConfigProvider>
          <ProjectProvider>
            <VoiceProvider>
              <Router>
                <div className="flex h-screen bg-gray-50">
                  {/* Navigation Sidebar */}
                  <Navigation currentRoute={currentRoute} onRouteChange={setCurrentRoute} />
                  
                  {/* Main Content Area */}
                  <div className="flex-1 flex flex-col overflow-hidden">
                    {/* Voice Interaction Panel */}
                    <VoiceInteraction />
                    
                    {/* Page Content */}
                    <main className="flex-1 overflow-y-auto p-6">
                      <Routes>
                        <Route path="/" element={<Navigate to="/dashboard" replace />} />
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/projects" element={<ProjectList />} />
                        <Route path="/analytics" element={<Analytics />} />
                        <Route path="/settings" element={<Settings />} />
                        <Route path="/privacy-settings" element={<PrivacySettings />} />
                        <Route path="*" element={<Navigate to="/dashboard" replace />} />
                      </Routes>
                    </main>
                  </div>
                </div>
              </Router>
            </VoiceProvider>
          </ProjectProvider>
        </ConfigProvider>
      </NotificationProvider>
    </ErrorBoundary>
  );
};

export default App;