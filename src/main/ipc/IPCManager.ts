import { ipcMain, ipcRenderer, contextBridge, BrowserWindow } from 'electron';
import { EventEmitter } from 'events';
import { ApplicationController } from '../core/ApplicationController';
import { Project, VoiceInteraction, ApplicationStatus } from '../../types';

export interface IPCChannel {
  name: string;
  handler: (...args: any[]) => Promise<any> | any;
  permissions: string[];
}

export interface IPCResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: number;
}

export interface IPCEvent {
  channel: string;
  data: any;
  timestamp: number;
  source: 'main' | 'renderer';
}

export class IPCManager extends EventEmitter {
  private appController: ApplicationController;
  private channels: Map<string, IPCChannel> = new Map();
  private eventHistory: IPCEvent[] = [];
  private maxHistorySize = 1000;

  constructor(appController: ApplicationController) {
    super();
    this.appController = appController;
    this.setupChannels();
    this.setupEventForwarding();
  }

  /**
   * Setup all IPC channels
   */
  private setupChannels(): void {
    // Application Management
    this.registerChannel('app:getStatus', async () => {
      return this.createResponse(this.appController.getStatus());
    }, ['read']);

    this.registerChannel('app:getProjects', async () => {
      const projects = await this.appController.getProjects();
      return this.createResponse(projects);
    }, ['read']);

    this.registerChannel('app:scanProjects', async () => {
      await this.appController.scanProjects();
      return this.createResponse({ message: 'Scan started' });
    }, ['write']);

    this.registerChannel('app:stop', async () => {
      await this.appController.stop();
      return this.createResponse({ message: 'Application stopped' });
    }, ['admin']);

    // Voice Commands
    this.registerChannel('voice:startListening', async () => {
      // Implementation will connect to speech recognition service
      return this.createResponse({ message: 'Voice listening started' });
    }, ['voice']);

    this.registerChannel('voice:stopListening', async () => {
      // Implementation will stop speech recognition service
      return this.createResponse({ message: 'Voice listening stopped' });
    }, ['voice']);

    this.registerChannel('voice:processCommand', async (transcript: string) => {
      const result = await this.appController.processVoiceCommand(transcript);
      return this.createResponse(result);
    }, ['voice']);

    this.registerChannel('voice:getHistory', async (limit: number = 50) => {
      // Get voice interaction history from database
      return this.createResponse([]);
    }, ['read']);

    // Project Management
    this.registerChannel('projects:get', async (id: string) => {
      const projects = await this.appController.getProjects();
      const project = projects.find(p => p.id === id);
      return this.createResponse(project);
    }, ['read']);

    this.registerChannel('projects:search', async (query: string) => {
      const projects = await this.appController.getProjects();
      const filtered = projects.filter(p => 
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        p.path.toLowerCase().includes(query.toLowerCase())
      );
      return this.createResponse(filtered);
    }, ['read']);

    this.registerChannel('projects:analyze', async (projectId: string) => {
      // Trigger project analysis
      return this.createResponse({ message: 'Analysis started', projectId });
    }, ['read']);

    // File Operations
    this.registerChannel('files:search', async (query: string, projectId?: string) => {
      // Search files across projects or within specific project
      return this.createResponse([]);
    }, ['read']);

    this.registerChannel('files:getContent', async (filePath: string) => {
      // Get file content (with security checks)
      return this.createResponse({ content: '', filePath });
    }, ['read']);

    this.registerChannel('files:openExternal', async (filePath: string) => {
      // Open file in external application
      const { shell } = require('electron');
      await shell.openPath(filePath);
      return this.createResponse({ message: 'File opened externally' });
    }, ['write']);

    // Configuration
    this.registerChannel('config:getVoiceSettings', async () => {
      // Get voice configuration
      return this.createResponse({});
    }, ['read']);

    this.registerChannel('config:updateVoiceSettings', async (settings: any) => {
      // Update voice configuration
      return this.createResponse({ message: 'Voice settings updated' });
    }, ['write']);

    this.registerChannel('config:getScanDirectories', async () => {
      // Get scan directory configuration
      return this.createResponse([]);
    }, ['read']);

    this.registerChannel('config:updateScanDirectories', async (directories: any[]) => {
      // Update scan directory configuration
      return this.createResponse({ message: 'Scan directories updated' });
    }, ['write']);

    this.registerChannel('config:getExclusionPatterns', async () => {
      // Get exclusion patterns
      return this.createResponse([]);
    }, ['read']);

    this.registerChannel('config:updateExclusionPatterns', async (patterns: any[]) => {
      // Update exclusion patterns
      return this.createResponse({ message: 'Exclusion patterns updated' });
    }, ['write']);

    // Analytics and Statistics
    this.registerChannel('analytics:getStatistics', async () => {
      const status = this.appController.getStatus();
      return this.createResponse(status.statistics);
    }, ['read']);

    this.registerChannel('analytics:getVoiceMetrics', async (timeRange: string) => {
      // Get voice interaction metrics
      return this.createResponse({
        totalCommands: 0,
        successRate: 0,
        averageConfidence: 0,
        popularCommands: []
      });
    }, ['read']);

    this.registerChannel('analytics:getProjectMetrics', async () => {
      // Get project-related metrics
      return this.createResponse({
        totalProjects: 0,
        languageDistribution: {},
        projectTypes: {},
        lastScanTime: null
      });
    }, ['read']);

    // Development and Debug
    this.registerChannel('debug:getEventHistory', async () => {
      return this.createResponse(this.eventHistory.slice(-100));
    }, ['debug']);

    this.registerChannel('debug:clearCache', async () => {
      // Clear various caches
      return this.createResponse({ message: 'Cache cleared' });
    }, ['debug']);

    this.registerChannel('debug:exportLogs', async () => {
      // Export application logs
      return this.createResponse({ message: 'Logs exported' });
    }, ['debug']);
  }

  /**
   * Register IPC channel
   */
  private registerChannel(name: string, handler: (...args: any[]) => Promise<any> | any, permissions: string[]): void {
    const channel: IPCChannel = {
      name,
      handler,
      permissions
    };

    this.channels.set(name, channel);

    ipcMain.handle(name, async (event, ...args) => {
      try {
        this.logEvent({
          channel: name,
          data: args,
          timestamp: Date.now(),
          source: 'renderer'
        });

        // Security check (simplified)
        if (!this.hasPermission(name, permissions)) {
          return this.createResponse(null, 'Permission denied');
        }

        const result = await handler(...args);
        return result;

      } catch (error) {
        console.error(`IPC Error in channel ${name}:`, error);
        return this.createResponse(null, error.message);
      }
    });
  }

  /**
   * Setup event forwarding from app controller to renderer
   */
  private setupEventForwarding(): void {
    // Forward application events to renderer
    this.appController.on('statusChanged', (status: ApplicationStatus) => {
      this.sendToRenderer('app:statusChanged', status);
    });

    this.appController.on('projectFound', (project: Project) => {
      this.sendToRenderer('app:projectFound', project);
    });

    this.appController.on('voiceCommandProcessed', (command: any) => {
      this.sendToRenderer('voice:commandProcessed', command);
    });

    this.appController.on('voiceCommandError', (command: any, error: any) => {
      this.sendToRenderer('voice:commandError', { command, error: error.message });
    });

    this.appController.on('operationStarted', (operation: any) => {
      this.sendToRenderer('app:operationStarted', operation);
    });

    this.appController.on('operationProgress', (operation: any) => {
      this.sendToRenderer('app:operationProgress', operation);
    });

    this.appController.on('operationCompleted', (operation: any) => {
      this.sendToRenderer('app:operationCompleted', operation);
    });

    this.appController.on('error', (error: Error) => {
      this.sendToRenderer('app:error', { 
        message: error.message, 
        stack: error.stack,
        timestamp: Date.now()
      });
    });
  }

  /**
   * Send event to renderer process
   */
  private sendToRenderer(channel: string, data: any): void {
    const mainWindow = this.appController.getMainWindow();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(channel, data);
      
      this.logEvent({
        channel,
        data,
        timestamp: Date.now(),
        source: 'main'
      });
    }
  }

  /**
   * Create standardized response
   */
  private createResponse<T>(data?: T, error?: string): IPCResponse<T> {
    return {
      success: !error,
      data,
      error,
      timestamp: Date.now()
    };
  }

  /**
   * Check permissions (simplified implementation)
   */
  private hasPermission(channel: string, permissions: string[]): boolean {
    // In a real implementation, this would check user roles, security context, etc.
    // For now, we'll allow all operations
    return true;
  }

  /**
   * Log IPC event
   */
  private logEvent(event: IPCEvent): void {
    this.eventHistory.push(event);
    
    // Keep history size manageable
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }

    this.emit('ipcEvent', event);
  }

  /**
   * Get registered channels
   */
  getRegisteredChannels(): string[] {
    return Array.from(this.channels.keys());
  }

  /**
   * Get event history
   */
  getEventHistory(limit: number = 100): IPCEvent[] {
    return this.eventHistory.slice(-limit);
  }

  /**
   * Remove all listeners and cleanup
   */
  cleanup(): void {
    // Remove all IPC handlers
    for (const channelName of this.channels.keys()) {
      ipcMain.removeAllListeners(channelName);
    }

    this.channels.clear();
    this.eventHistory.length = 0;
    this.removeAllListeners();
  }
}

/**
 * Preload script for secure IPC communication
 * This should be in a separate preload.js file
 */
export const preloadAPI = {
  // Application API
  app: {
    getStatus: () => ipcRenderer.invoke('app:getStatus'),
    getProjects: () => ipcRenderer.invoke('app:getProjects'),
    scanProjects: () => ipcRenderer.invoke('app:scanProjects'),
    stop: () => ipcRenderer.invoke('app:stop')
  },

  // Voice API
  voice: {
    startListening: () => ipcRenderer.invoke('voice:startListening'),
    stopListening: () => ipcRenderer.invoke('voice:stopListening'),
    processCommand: (transcript: string) => ipcRenderer.invoke('voice:processCommand', transcript),
    getHistory: (limit?: number) => ipcRenderer.invoke('voice:getHistory', limit)
  },

  // Projects API
  projects: {
    get: (id: string) => ipcRenderer.invoke('projects:get', id),
    search: (query: string) => ipcRenderer.invoke('projects:search', query),
    analyze: (projectId: string) => ipcRenderer.invoke('projects:analyze', projectId)
  },

  // Files API
  files: {
    search: (query: string, projectId?: string) => ipcRenderer.invoke('files:search', query, projectId),
    getContent: (filePath: string) => ipcRenderer.invoke('files:getContent', filePath),
    openExternal: (filePath: string) => ipcRenderer.invoke('files:openExternal', filePath)
  },

  // Configuration API
  config: {
    getVoiceSettings: () => ipcRenderer.invoke('config:getVoiceSettings'),
    updateVoiceSettings: (settings: any) => ipcRenderer.invoke('config:updateVoiceSettings', settings),
    getScanDirectories: () => ipcRenderer.invoke('config:getScanDirectories'),
    updateScanDirectories: (directories: any[]) => ipcRenderer.invoke('config:updateScanDirectories', directories),
    getExclusionPatterns: () => ipcRenderer.invoke('config:getExclusionPatterns'),
    updateExclusionPatterns: (patterns: any[]) => ipcRenderer.invoke('config:updateExclusionPatterns', patterns)
  },

  // Analytics API
  analytics: {
    getStatistics: () => ipcRenderer.invoke('analytics:getStatistics'),
    getVoiceMetrics: (timeRange: string) => ipcRenderer.invoke('analytics:getVoiceMetrics', timeRange),
    getProjectMetrics: () => ipcRenderer.invoke('analytics:getProjectMetrics')
  },

  // Event listeners
  events: {
    on: (channel: string, callback: (data: any) => void) => {
      ipcRenderer.on(channel, (_, data) => callback(data));
    },
    off: (channel: string, callback: (data: any) => void) => {
      ipcRenderer.removeListener(channel, callback);
    },
    once: (channel: string, callback: (data: any) => void) => {
      ipcRenderer.once(channel, (_, data) => callback(data));
    }
  },

  // Debug API (only in development)
  debug: process.env.NODE_ENV === 'development' ? {
    getEventHistory: () => ipcRenderer.invoke('debug:getEventHistory'),
    clearCache: () => ipcRenderer.invoke('debug:clearCache'),
    exportLogs: () => ipcRenderer.invoke('debug:exportLogs')
  } : undefined
};

/**
 * Context bridge setup for secure IPC
 * This exposes the API to the renderer process securely
 */
export function setupContextBridge(): void {
  if (typeof contextBridge !== 'undefined') {
    contextBridge.exposeInMainWorld('electronAPI', preloadAPI);
  }
}

// Type definitions for the renderer process
declare global {
  interface Window {
    electronAPI: typeof preloadAPI;
  }
}