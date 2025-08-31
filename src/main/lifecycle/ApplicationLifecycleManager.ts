import { app, BrowserWindow, dialog } from 'electron';
import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs-extra';
import * as os from 'os';
import { ApplicationController } from '../core/ApplicationController';
import { EventSystem, eventSystem } from '../events/EventSystem';
import { IPCManager } from '../ipc/IPCManager';

export interface LifecyclePhase {
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  startTime?: Date;
  endTime?: Date;
  duration?: number;
  error?: Error;
  dependencies: string[];
  retryCount: number;
  maxRetries: number;
}

export interface LifecycleOptions {
  enableAutoRestart: boolean;
  crashReportPath: string;
  maxRetries: number;
  retryDelay: number;
  enableRecovery: boolean;
  gracefulShutdownTimeout: number;
  enableMetrics: boolean;
}

export interface CrashReport {
  id: string;
  timestamp: Date;
  error: any;
  stackTrace: string;
  systemInfo: SystemInfo;
  applicationState: any;
  userActions: any[];
  reproductionSteps: string;
}

export interface SystemInfo {
  platform: string;
  arch: string;
  version: string;
  memory: NodeJS.MemoryUsage;
  uptime: number;
  loadAverage: number[];
}

export interface RecoveryAction {
  type: 'restart' | 'reset_config' | 'clear_cache' | 'safe_mode';
  description: string;
  automatic: boolean;
  priority: number;
}

export class ApplicationLifecycleManager extends EventEmitter {
  private appController: ApplicationController | null = null;
  private ipcManager: IPCManager | null = null;
  private isInitialized = false;
  private isShuttingDown = false;
  private crashCount = 0;
  private lastCrashTime?: Date;
  private startupPhases: Map<string, LifecyclePhase> = new Map();
  private shutdownPhases: Map<string, LifecyclePhase> = new Map();
  private options: LifecycleOptions;
  private recoveryActions: RecoveryAction[] = [];

  constructor(options: Partial<LifecycleOptions> = {}) {
    super();
    
    this.options = {
      enableAutoRestart: true,
      crashReportPath: path.join(os.homedir(), '.project-inventory', 'crash-reports'),
      maxRetries: 3,
      retryDelay: 5000,
      enableRecovery: true,
      gracefulShutdownTimeout: 30000,
      enableMetrics: true,
      ...options
    };

    this.setupLifecyclePhases();
    this.setupErrorHandling();
    this.setupElectronEvents();
  }

  /**
   * Initialize the application
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      throw new Error('Application already initialized');
    }

    try {
      eventSystem.emit('lifecycle:startup_started', {}, 'lifecycle-manager');
      
      // Execute startup phases
      await this.executeStartupPhases();
      
      this.isInitialized = true;
      eventSystem.emit('lifecycle:startup_completed', {}, 'lifecycle-manager');
      
      this.emit('initialized');
      
    } catch (error) {
      eventSystem.emit('lifecycle:startup_failed', { error: error.message }, 'lifecycle-manager');
      await this.handleStartupFailure(error as Error);
      throw error;
    }
  }

  /**
   * Shutdown the application gracefully
   */
  async shutdown(force = false): Promise<void> {
    if (this.isShuttingDown) {
      return;
    }

    this.isShuttingDown = true;
    eventSystem.emit('lifecycle:shutdown_started', { force }, 'lifecycle-manager');

    try {
      // Execute shutdown phases
      if (force) {
        await this.executeForceShutdown();
      } else {
        await this.executeGracefulShutdown();
      }
      
      eventSystem.emit('lifecycle:shutdown_completed', {}, 'lifecycle-manager');
      this.emit('shutdown');
      
    } catch (error) {
      eventSystem.emit('lifecycle:shutdown_failed', { error: error.message }, 'lifecycle-manager');
      console.error('Shutdown error:', error);
      
      // Force shutdown if graceful shutdown fails
      if (!force) {
        await this.executeForceShutdown();
      }
    }
  }

  /**
   * Restart the application
   */
  async restart(reason?: string): Promise<void> {
    eventSystem.emit('lifecycle:restart_initiated', { reason }, 'lifecycle-manager');
    
    try {
      await this.shutdown();
      
      // Relaunch the application
      app.relaunch();
      app.exit(0);
      
    } catch (error) {
      console.error('Restart failed:', error);
      throw error;
    }
  }

  /**
   * Handle application crash
   */
  async handleCrash(error: Error, context?: any): Promise<void> {
    this.crashCount++;
    this.lastCrashTime = new Date();
    
    eventSystem.emit('lifecycle:crash_detected', { 
      error: error.message, 
      crashCount: this.crashCount 
    }, 'lifecycle-manager');

    // Generate crash report
    const crashReport = await this.generateCrashReport(error, context);
    await this.saveCrashReport(crashReport);

    // Determine recovery strategy
    const recoveryAction = this.determineRecoveryAction();
    
    if (recoveryAction.automatic && this.options.enableAutoRestart) {
      await this.executeRecoveryAction(recoveryAction);
    } else {
      await this.showRecoveryDialog(crashReport, recoveryAction);
    }
  }

  /**
   * Check application health
   */
  async performHealthCheck(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    issues: string[];
    metrics: any;
  }> {
    const issues: string[] = [];
    const metrics = {
      memoryUsage: process.memoryUsage(),
      uptime: process.uptime(),
      crashCount: this.crashCount,
      lastCrash: this.lastCrashTime
    };

    // Check memory usage
    const memoryMB = metrics.memoryUsage.heapUsed / 1024 / 1024;
    if (memoryMB > 500) {
      issues.push('High memory usage detected');
    }

    // Check recent crashes
    if (this.crashCount > 0 && this.lastCrashTime) {
      const timeSinceLastCrash = Date.now() - this.lastCrashTime.getTime();
      if (timeSinceLastCrash < 300000) { // 5 minutes
        issues.push('Recent crash detected');
      }
    }

    // Check application controller status
    if (this.appController) {
      const status = this.appController.getStatus();
      if (status.status === 'error') {
        issues.push('Application controller in error state');
      }
    }

    const overallStatus = issues.length === 0 ? 'healthy' : 
                         issues.length <= 2 ? 'degraded' : 'unhealthy';

    return { status: overallStatus, issues, metrics };
  }

  // Private methods
  private setupLifecyclePhases(): void {
    // Startup phases
    this.addStartupPhase('initialize_event_system', [], 0);
    this.addStartupPhase('initialize_database', ['initialize_event_system'], 0);
    this.addStartupPhase('initialize_configuration', ['initialize_event_system'], 0);
    this.addStartupPhase('initialize_app_controller', ['initialize_database', 'initialize_configuration'], 0);
    this.addStartupPhase('initialize_ipc', ['initialize_app_controller'], 0);
    this.addStartupPhase('start_services', ['initialize_ipc'], 0);
    this.addStartupPhase('create_ui', ['start_services'], 0);

    // Shutdown phases
    this.addShutdownPhase('stop_ui', [], 0);
    this.addShutdownPhase('stop_services', ['stop_ui'], 0);
    this.addShutdownPhase('cleanup_ipc', ['stop_services'], 0);
    this.addShutdownPhase('cleanup_app_controller', ['cleanup_ipc'], 0);
    this.addShutdownPhase('cleanup_database', ['cleanup_app_controller'], 0);
    this.addShutdownPhase('cleanup_event_system', ['cleanup_database'], 0);
  }

  private addStartupPhase(name: string, dependencies: string[], maxRetries: number): void {
    this.startupPhases.set(name, {
      name,
      status: 'pending',
      dependencies,
      retryCount: 0,
      maxRetries
    });
  }

  private addShutdownPhase(name: string, dependencies: string[], maxRetries: number): void {
    this.shutdownPhases.set(name, {
      name,
      status: 'pending',
      dependencies,
      retryCount: 0,
      maxRetries
    });
  }

  private async executeStartupPhases(): Promise<void> {
    const phases = this.getExecutionOrder(this.startupPhases);
    
    for (const phaseName of phases) {
      const phase = this.startupPhases.get(phaseName)!;
      await this.executePhase(phase, this.getStartupPhaseHandler(phaseName));
    }
  }

  private async executeGracefulShutdown(): Promise<void> {
    const phases = this.getExecutionOrder(this.shutdownPhases);
    
    for (const phaseName of phases) {
      const phase = this.shutdownPhases.get(phaseName)!;
      await this.executePhase(phase, this.getShutdownPhaseHandler(phaseName));
    }
  }

  private async executeForceShutdown(): Promise<void> {
    // Force shutdown without waiting for phases
    try {
      if (this.appController) {
        await this.appController.emergencyShutdown();
      }
      if (this.ipcManager) {
        this.ipcManager.cleanup();
      }
      eventSystem.destroy();
    } catch (error) {
      console.error('Force shutdown error:', error);
    }
  }

  private async executePhase(phase: LifecyclePhase, handler: () => Promise<void>): Promise<void> {
    phase.status = 'running';
    phase.startTime = new Date();
    
    try {
      await handler();
      phase.status = 'completed';
      phase.endTime = new Date();
      phase.duration = phase.endTime.getTime() - phase.startTime.getTime();
      
    } catch (error) {
      phase.error = error as Error;
      phase.retryCount++;
      
      if (phase.retryCount <= phase.maxRetries) {
        // Retry the phase
        await new Promise(resolve => setTimeout(resolve, this.options.retryDelay));
        await this.executePhase(phase, handler);
      } else {
        phase.status = 'failed';
        throw error;
      }
    }
  }

  private getStartupPhaseHandler(phaseName: string): () => Promise<void> {
    const handlers: Record<string, () => Promise<void>> = {
      initialize_event_system: async () => {
        // Event system is already initialized in constructor
      },
      initialize_database: async () => {
        // Database initialization will be handled by app controller
      },
      initialize_configuration: async () => {
        // Configuration initialization will be handled by app controller
      },
      initialize_app_controller: async () => {
        this.appController = new ApplicationController();
        await this.appController.start();
      },
      initialize_ipc: async () => {
        if (this.appController) {
          this.ipcManager = new IPCManager(this.appController);
        }
      },
      start_services: async () => {
        // Services started by app controller
      },
      create_ui: async () => {
        // UI created by app controller
      }
    };

    return handlers[phaseName] || (async () => {});
  }

  private getShutdownPhaseHandler(phaseName: string): () => Promise<void> {
    const handlers: Record<string, () => Promise<void>> = {
      stop_ui: async () => {
        // UI will be closed by app controller
      },
      stop_services: async () => {
        // Services will be stopped by app controller
      },
      cleanup_ipc: async () => {
        if (this.ipcManager) {
          this.ipcManager.cleanup();
          this.ipcManager = null;
        }
      },
      cleanup_app_controller: async () => {
        if (this.appController) {
          await this.appController.stop();
          this.appController = null;
        }
      },
      cleanup_database: async () => {
        // Database cleanup handled by app controller
      },
      cleanup_event_system: async () => {
        eventSystem.destroy();
      }
    };

    return handlers[phaseName] || (async () => {});
  }

  private getExecutionOrder(phases: Map<string, LifecyclePhase>): string[] {
    const order: string[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (phaseName: string): void => {
      if (visiting.has(phaseName)) {
        throw new Error(`Circular dependency detected: ${phaseName}`);
      }
      if (visited.has(phaseName)) {
        return;
      }

      visiting.add(phaseName);
      const phase = phases.get(phaseName);
      if (phase) {
        for (const dep of phase.dependencies) {
          visit(dep);
        }
      }
      visiting.delete(phaseName);
      visited.add(phaseName);
      order.push(phaseName);
    };

    for (const phaseName of phases.keys()) {
      visit(phaseName);
    }

    return order;
  }

  private setupErrorHandling(): void {
    process.on('uncaughtException', (error) => {
      console.error('Uncaught Exception:', error);
      this.handleCrash(error, { type: 'uncaughtException' });
    });

    process.on('unhandledRejection', (reason, promise) => {
      const error = new Error(`Unhandled Rejection: ${reason}`);
      console.error('Unhandled Rejection:', reason);
      this.handleCrash(error, { type: 'unhandledRejection', promise });
    });
  }

  private setupElectronEvents(): void {
    app.on('before-quit', async (event) => {
      if (!this.isShuttingDown) {
        event.preventDefault();
        await this.shutdown();
        app.quit();
      }
    });

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        app.quit();
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && this.appController) {
        // Recreate window on macOS
      }
    });
  }

  private async generateCrashReport(error: Error, context?: any): Promise<CrashReport> {
    return {
      id: `crash_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack
      },
      stackTrace: error.stack || '',
      systemInfo: {
        platform: os.platform(),
        arch: os.arch(),
        version: os.release(),
        memory: process.memoryUsage(),
        uptime: process.uptime(),
        loadAverage: os.loadavg()
      },
      applicationState: this.appController ? this.appController.getStatus() : null,
      userActions: eventSystem.getEventHistory('user:', 10),
      reproductionSteps: this.generateReproductionSteps()
    };
  }

  private async saveCrashReport(report: CrashReport): Promise<void> {
    try {
      await fs.ensureDir(this.options.crashReportPath);
      const filePath = path.join(this.options.crashReportPath, `${report.id}.json`);
      await fs.writeJson(filePath, report, { spaces: 2 });
    } catch (error) {
      console.error('Failed to save crash report:', error);
    }
  }

  private determineRecoveryAction(): RecoveryAction {
    if (this.crashCount >= this.options.maxRetries) {
      return {
        type: 'safe_mode',
        description: 'Start in safe mode due to repeated crashes',
        automatic: false,
        priority: 1
      };
    }

    return {
      type: 'restart',
      description: 'Restart the application',
      automatic: true,
      priority: 3
    };
  }

  private async executeRecoveryAction(action: RecoveryAction): Promise<void> {
    switch (action.type) {
      case 'restart':
        await this.restart('crash_recovery');
        break;
      case 'safe_mode':
        // Implementation for safe mode
        break;
      case 'reset_config':
        // Reset configuration to defaults
        break;
      case 'clear_cache':
        // Clear application cache
        break;
    }
  }

  private async showRecoveryDialog(report: CrashReport, action: RecoveryAction): Promise<void> {
    const choice = await dialog.showMessageBox({
      type: 'error',
      title: 'Application Error',
      message: 'The application has encountered an error and needs to restart.',
      detail: `Error: ${report.error.message}\n\nRecommended action: ${action.description}`,
      buttons: ['Restart', 'Safe Mode', 'Exit'],
      defaultId: 0
    });

    switch (choice.response) {
      case 0:
        await this.restart('user_choice');
        break;
      case 1:
        // Start in safe mode
        break;
      case 2:
        app.quit();
        break;
    }
  }

  private async handleStartupFailure(error: Error): Promise<void> {
    const crashReport = await this.generateCrashReport(error, { phase: 'startup' });
    await this.saveCrashReport(crashReport);
    
    await dialog.showErrorBox(
      'Startup Failed',
      `The application failed to start: ${error.message}`
    );
  }

  private generateReproductionSteps(): string {
    // Generate steps based on recent events
    const recentEvents = eventSystem.getEventHistory(undefined, 5);
    return recentEvents
      .map(event => `${event.type}: ${JSON.stringify(event.payload)}`)
      .join('\n');
  }

  /**
   * Get lifecycle status
   */
  getLifecycleStatus(): {
    isInitialized: boolean;
    isShuttingDown: boolean;
    crashCount: number;
    startupPhases: LifecyclePhase[];
    shutdownPhases: LifecyclePhase[];
  } {
    return {
      isInitialized: this.isInitialized,
      isShuttingDown: this.isShuttingDown,
      crashCount: this.crashCount,
      startupPhases: Array.from(this.startupPhases.values()),
      shutdownPhases: Array.from(this.shutdownPhases.values())
    };
  }
}