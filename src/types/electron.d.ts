/**
 * TypeScript declarations for Electron API
 * Provides type safety for the electronAPI exposed through the preload script
 */

declare global {
  interface Window {
    electronAPI: {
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
    };
  }
}

export {};