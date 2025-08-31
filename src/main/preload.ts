import { contextBridge, ipcRenderer } from 'electron';

/**
 * Electron Preload Script
 * Provides secure API bridge between main and renderer processes
 */

// Define the API interface
interface ElectronAPI {
  // Project operations
  scanDirectory: (path: string, options?: any) => Promise<any>;
  getProjects: () => Promise<any[]>;
  getProject: (id: number) => Promise<any>;
  updateProject: (id: number, updates: any) => Promise<void>;
  deleteProject: (id: number) => Promise<void>;
  
  // File operations
  analyzeFile: (filePath: string) => Promise<any>;
  searchFiles: (criteria: any) => Promise<any[]>;
  getFileContent: (filePath: string) => Promise<string>;
  watchFile: (filePath: string) => Promise<void>;
  unwatchFile: (filePath: string) => Promise<void>;
  
  // Voice operations
  startListening: (options?: any) => Promise<void>;
  stopListening: () => Promise<void>;
  processVoiceCommand: (transcript: string) => Promise<any>;
  getVoiceSettings: () => Promise<any>;
  updateVoiceSettings: (settings: any) => Promise<void>;
  
  // Configuration
  getConfig: () => Promise<any>;
  updateConfig: (updates: any) => Promise<void>;
  resetConfig: () => Promise<void>;
  
  // Privacy
  getPrivacySettings: () => Promise<any>;
  updatePrivacySettings: (settings: any) => Promise<void>;
  requestConsent: (scope: string, purpose: string) => Promise<boolean>;
  revokeConsent: (scope: string) => Promise<void>;
  getConsentStatus: () => Promise<any>;
  getComplianceStatus: () => Promise<any>;
  exportUserData: () => Promise<any>;
  deleteUserData: () => Promise<void>;
  performDataCleanup: () => Promise<void>;
  getVoiceDataStats: () => Promise<any>;
  grantConsent: (scope: string) => Promise<void>;
  
  // Performance
  getMemoryUsage: () => Promise<any>;
  optimizeMemory: () => Promise<any>;
  getPerformanceMetrics: () => Promise<any>;
  
  // Event listeners
  onProjectDiscovered: (callback: (project: any) => void) => () => void;
  onProjectUpdated: (callback: (project: any) => void) => () => void;
  onScanProgress: (callback: (progress: any) => void) => () => void;
  onScanCompleted: (callback: (results: any) => void) => () => void;
  onVoiceTranscript: (callback: (transcript: string) => void) => () => void;
  onVoiceCommandResult: (callback: (result: any) => void) => () => void;
  onFileChanged: (callback: (filePath: string) => void) => () => void;
  onMemoryWarning: (callback: (warning: any) => void) => () => void;
  onOptimizationCompleted: (callback: (result: any) => void) => () => void;
  onPrivacyConsentGranted: (callback: (data: any) => void) => () => void;
  onPrivacyConsentRevoked: (callback: (data: any) => void) => () => void;
  
  // Menu events
  onMenuScanProjects: (callback: () => void) => () => void;
  onMenuOpenFolder: (callback: (folderPath: string) => void) => () => void;
  onMenuOpenPreferences: (callback: () => void) => () => void;
  onMenuStartVoice: (callback: () => void) => () => void;
  onMenuStopVoice: (callback: () => void) => () => void;
  onMenuVoiceSettings: (callback: () => void) => () => void;
  onMenuPrivacySettings: (callback: () => void) => () => void;
  onMenuNavigate: (callback: (route: string) => void) => () => void;
  onMenuPerformanceMonitor: (callback: () => void) => () => void;
  onMenuMemoryOptimized: (callback: (result: any) => void) => () => void;
  onMenuExportData: (callback: () => void) => () => void;
  onMenuImportData: (callback: () => void) => () => void;
  onMenuVoiceCommands: (callback: () => void) => () => void;
  onMenuShortcuts: (callback: () => void) => () => void;
  onMenuAbout: (callback: () => void) => () => void;
  
  // System information
  platform: string;
  version: string;
}

// Create the API object
const electronAPI: ElectronAPI = {
  // Project operations
  scanDirectory: (path: string, options?: any) => 
    ipcRenderer.invoke('project:scan-directory', path, options),
  getProjects: () => 
    ipcRenderer.invoke('project:get-all'),
  getProject: (id: number) => 
    ipcRenderer.invoke('project:get-by-id', id),
  updateProject: (id: number, updates: any) => 
    ipcRenderer.invoke('project:update', id, updates),
  deleteProject: (id: number) => 
    ipcRenderer.invoke('project:delete', id),
  
  // File operations
  analyzeFile: (filePath: string) => 
    ipcRenderer.invoke('file:analyze', filePath),
  searchFiles: (criteria: any) => 
    ipcRenderer.invoke('file:search', criteria),
  getFileContent: (filePath: string) => 
    ipcRenderer.invoke('file:get-content', filePath),
  watchFile: (filePath: string) => 
    ipcRenderer.invoke('file:watch', filePath),
  unwatchFile: (filePath: string) => 
    ipcRenderer.invoke('file:unwatch', filePath),
  
  // Voice operations
  startListening: (options?: any) => 
    ipcRenderer.invoke('voice:start-listening', options),
  stopListening: () => 
    ipcRenderer.invoke('voice:stop-listening'),
  processVoiceCommand: (transcript: string) => 
    ipcRenderer.invoke('voice:process-command', transcript),
  getVoiceSettings: () => 
    ipcRenderer.invoke('voice:get-settings'),
  updateVoiceSettings: (settings: any) => 
    ipcRenderer.invoke('voice:update-settings', settings),
  
  // Configuration
  getConfig: () => 
    ipcRenderer.invoke('config:get'),
  updateConfig: (updates: any) => 
    ipcRenderer.invoke('config:update', updates),
  resetConfig: () => 
    ipcRenderer.invoke('config:reset'),
  
  // Privacy
  getPrivacySettings: () => 
    ipcRenderer.invoke('privacy:get-settings'),
  updatePrivacySettings: (settings: any) => 
    ipcRenderer.invoke('privacy:update-settings', settings),
  requestConsent: (scope: string, purpose: string) => 
    ipcRenderer.invoke('privacy:request-consent', scope, purpose),
  revokeConsent: (scope: string) => 
    ipcRenderer.invoke('privacy:revoke-consent', scope),
  getConsentStatus: () => 
    ipcRenderer.invoke('privacy:get-consent-status'),
  getComplianceStatus: () => 
    ipcRenderer.invoke('privacy:get-compliance-status'),
  exportUserData: () => 
    ipcRenderer.invoke('privacy:export-data'),
  deleteUserData: () => 
    ipcRenderer.invoke('privacy:delete-data'),
  performDataCleanup: () => 
    ipcRenderer.invoke('privacy:cleanup-data'),
  getVoiceDataStats: () => 
    ipcRenderer.invoke('privacy:get-voice-data-stats'),
  grantConsent: (scope: string) => 
    ipcRenderer.invoke('privacy:grant-consent', scope),
  
  // Performance
  getMemoryUsage: () => 
    ipcRenderer.invoke('performance:get-memory-usage'),
  optimizeMemory: () => 
    ipcRenderer.invoke('performance:optimize-memory'),
  getPerformanceMetrics: () => 
    ipcRenderer.invoke('performance:get-metrics'),
  
  // Event listeners
  onProjectDiscovered: (callback: (project: any) => void) => {
    const subscription = (_: any, project: any) => callback(project);
    ipcRenderer.on('project-discovered', subscription);
    return () => ipcRenderer.removeListener('project-discovered', subscription);
  },
  
  onProjectUpdated: (callback: (project: any) => void) => {
    const subscription = (_: any, project: any) => callback(project);
    ipcRenderer.on('project-updated', subscription);
    return () => ipcRenderer.removeListener('project-updated', subscription);
  },
  
  onScanProgress: (callback: (progress: any) => void) => {
    const subscription = (_: any, progress: any) => callback(progress);
    ipcRenderer.on('scan-progress', subscription);
    return () => ipcRenderer.removeListener('scan-progress', subscription);
  },
  
  onScanCompleted: (callback: (results: any) => void) => {
    const subscription = (_: any, results: any) => callback(results);
    ipcRenderer.on('scan-completed', subscription);
    return () => ipcRenderer.removeListener('scan-completed', subscription);
  },
  
  onVoiceTranscript: (callback: (transcript: string) => void) => {
    const subscription = (_: any, transcript: string) => callback(transcript);
    ipcRenderer.on('voice-transcript', subscription);
    return () => ipcRenderer.removeListener('voice-transcript', subscription);
  },
  
  onVoiceCommandResult: (callback: (result: any) => void) => {
    const subscription = (_: any, result: any) => callback(result);
    ipcRenderer.on('voice-command-result', subscription);
    return () => ipcRenderer.removeListener('voice-command-result', subscription);
  },
  
  onFileChanged: (callback: (filePath: string) => void) => {
    const subscription = (_: any, filePath: string) => callback(filePath);
    ipcRenderer.on('file-changed', subscription);
    return () => ipcRenderer.removeListener('file-changed', subscription);
  },
  
  onMemoryWarning: (callback: (warning: any) => void) => {
    const subscription = (_: any, warning: any) => callback(warning);
    ipcRenderer.on('memory-warning', subscription);
    return () => ipcRenderer.removeListener('memory-warning', subscription);
  },
  
  onOptimizationCompleted: (callback: (result: any) => void) => {
    const subscription = (_: any, result: any) => callback(result);
    ipcRenderer.on('optimization-completed', subscription);
    return () => ipcRenderer.removeListener('optimization-completed', subscription);
  },
  
  onPrivacyConsentGranted: (callback: (data: any) => void) => {
    const subscription = (_: any, data: any) => callback(data);
    ipcRenderer.on('privacy-consent-granted', subscription);
    return () => ipcRenderer.removeListener('privacy-consent-granted', subscription);
  },
  
  onPrivacyConsentRevoked: (callback: (data: any) => void) => {
    const subscription = (_: any, data: any) => callback(data);
    ipcRenderer.on('privacy-consent-revoked', subscription);
    return () => ipcRenderer.removeListener('privacy-consent-revoked', subscription);
  },
  
  // Menu events
  onMenuScanProjects: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-scan-projects', subscription);
    return () => ipcRenderer.removeListener('menu-scan-projects', subscription);
  },
  
  onMenuOpenFolder: (callback: (folderPath: string) => void) => {
    const subscription = (_: any, folderPath: string) => callback(folderPath);
    ipcRenderer.on('menu-open-folder', subscription);
    return () => ipcRenderer.removeListener('menu-open-folder', subscription);
  },
  
  onMenuOpenPreferences: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-open-preferences', subscription);
    return () => ipcRenderer.removeListener('menu-open-preferences', subscription);
  },
  
  onMenuStartVoice: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-start-voice', subscription);
    return () => ipcRenderer.removeListener('menu-start-voice', subscription);
  },
  
  onMenuStopVoice: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-stop-voice', subscription);
    return () => ipcRenderer.removeListener('menu-stop-voice', subscription);
  },
  
  onMenuVoiceSettings: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-voice-settings', subscription);
    return () => ipcRenderer.removeListener('menu-voice-settings', subscription);
  },
  
  onMenuPrivacySettings: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-privacy-settings', subscription);
    return () => ipcRenderer.removeListener('menu-privacy-settings', subscription);
  },
  
  onMenuNavigate: (callback: (route: string) => void) => {
    const subscription = (_: any, route: string) => callback(route);
    ipcRenderer.on('menu-navigate', subscription);
    return () => ipcRenderer.removeListener('menu-navigate', subscription);
  },
  
  onMenuPerformanceMonitor: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-performance-monitor', subscription);
    return () => ipcRenderer.removeListener('menu-performance-monitor', subscription);
  },
  
  onMenuMemoryOptimized: (callback: (result: any) => void) => {
    const subscription = (_: any, result: any) => callback(result);
    ipcRenderer.on('menu-memory-optimized', subscription);
    return () => ipcRenderer.removeListener('menu-memory-optimized', subscription);
  },
  
  onMenuExportData: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-export-data', subscription);
    return () => ipcRenderer.removeListener('menu-export-data', subscription);
  },
  
  onMenuImportData: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-import-data', subscription);
    return () => ipcRenderer.removeListener('menu-import-data', subscription);
  },
  
  onMenuVoiceCommands: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-voice-commands', subscription);
    return () => ipcRenderer.removeListener('menu-voice-commands', subscription);
  },
  
  onMenuShortcuts: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-shortcuts', subscription);
    return () => ipcRenderer.removeListener('menu-shortcuts', subscription);
  },
  
  onMenuAbout: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('menu-about', subscription);
    return () => ipcRenderer.removeListener('menu-about', subscription);
  },
  
  // System information
  platform: process.platform,
  version: process.env.npm_package_version || '1.0.0'
};

// Expose the API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', electronAPI);

// Type declaration for TypeScript
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}