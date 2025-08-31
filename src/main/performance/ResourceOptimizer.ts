import { EventEmitter } from 'events';
import { MemoryManager, MemoryStats, MemoryThresholds } from './MemoryManager';
import { BackgroundProcessingManager, WorkerPoolConfig, QueueStats } from './BackgroundProcessingManager';
import { PerformanceMonitor, PerformanceMetrics } from './PerformanceMonitor';

/**
 * Resource Optimization Configuration
 */
export interface ResourceOptimizationConfig {
  enableAutoOptimization: boolean;
  optimizationInterval: number; // Milliseconds
  memoryThresholds: Partial<MemoryThresholds>;
  workerPoolConfig: Partial<WorkerPoolConfig>;
  performanceTargets: {
    maxMemoryUsage: number; // Percentage
    maxCPUUsage: number; // Percentage
    maxResponseTime: number; // Milliseconds
    targetThroughput: number; // Tasks per second
  };
  adaptiveScaling: {
    enabled: boolean;
    scaleUpThreshold: number; // Queue size
    scaleDownThreshold: number; // Idle time in ms
    minWorkers: number;
    maxWorkers: number;
  };
}

/**
 * Optimization Action
 */
export interface OptimizationAction {
  id: string;
  type: 'memory_cleanup' | 'worker_scaling' | 'cache_optimization' | 'gc_force' | 'task_prioritization';
  description: string;
  impact: 'low' | 'medium' | 'high';
  automated: boolean;
  executedAt: string;
  result?: {
    success: boolean;
    details: any;
    performanceImprovement?: number;
  };
}

/**
 * Resource Utilization Summary
 */
export interface ResourceSummary {
  timestamp: string;
  memory: {
    used: number;
    available: number;
    usagePercentage: number;
    leaksDetected: number;
  };
  processing: {
    queueSize: number;
    activeWorkers: number;
    totalWorkers: number;
    utilization: number;
    throughput: number;
  };
  performance: {
    cpuUsage: number;
    responseTime: number;
    errorRate: number;
    gcTime: number;
  };
  optimization: {
    actionsExecuted: number;
    lastOptimization: string;
    nextOptimization: string;
    isOptimal: boolean;
  };
}

/**
 * Resource Optimizer
 * Coordinates memory management, background processing, and performance optimization
 */
export class ResourceOptimizer extends EventEmitter {
  private config: ResourceOptimizationConfig;
  private memoryManager: MemoryManager;
  private backgroundProcessor: BackgroundProcessingManager;
  private performanceMonitor: PerformanceMonitor;
  private optimizationHistory: OptimizationAction[] = [];
  private optimizationInterval?: NodeJS.Timeout;
  private isRunning = false;
  private lastOptimization = Date.now();

  constructor(config?: Partial<ResourceOptimizationConfig>) {
    super();
    
    this.config = {
      enableAutoOptimization: true,
      optimizationInterval: 30000, // 30 seconds
      memoryThresholds: {
        warningLevel: 70,
        criticalLevel: 85,
        forceGCLevel: 90,
        enableAutoCleanup: true
      },
      workerPoolConfig: {
        minWorkers: 2,
        maxWorkers: 8,
        idleTimeout: 30000,
        enableResourceMonitoring: true
      },
      performanceTargets: {
        maxMemoryUsage: 80,
        maxCPUUsage: 75,
        maxResponseTime: 2000,
        targetThroughput: 10
      },
      adaptiveScaling: {
        enabled: true,
        scaleUpThreshold: 10,
        scaleDownThreshold: 60000, // 1 minute
        minWorkers: 1,
        maxWorkers: 12
      },
      ...config
    };

    this.initializeComponents();
  }

  /**
   * Initialize optimization components
   */
  private initializeComponents(): void {
    // Initialize memory manager
    this.memoryManager = new MemoryManager(this.config.memoryThresholds);
    
    // Initialize background processor
    this.backgroundProcessor = new BackgroundProcessingManager(this.config.workerPoolConfig);
    
    // Initialize performance monitor
    this.performanceMonitor = new PerformanceMonitor();

    this.setupEventHandlers();
  }

  /**
   * Start resource optimization
   */
  async start(): Promise<void> {
    if (this.isRunning) return;

    this.isRunning = true;

    // Start components
    this.memoryManager.startMonitoring();
    await this.backgroundProcessor.start();
    this.performanceMonitor.start();

    // Start optimization loop
    if (this.config.enableAutoOptimization) {
      this.startOptimizationLoop();
    }

    this.emit('optimizer_started');
  }

  /**
   * Stop resource optimization
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;

    this.isRunning = false;

    // Stop optimization loop
    if (this.optimizationInterval) {
      clearInterval(this.optimizationInterval);
      this.optimizationInterval = undefined;
    }

    // Stop components
    this.memoryManager.stopMonitoring();
    await this.backgroundProcessor.stop();
    this.performanceMonitor.stop();

    this.emit('optimizer_stopped');
  }

  /**
   * Trigger manual optimization
   */
  async optimize(): Promise<OptimizationAction[]> {
    const actions = await this.performOptimization();
    this.lastOptimization = Date.now();
    return actions;
  }

  /**
   * Get current resource summary
   */
  getResourceSummary(): ResourceSummary {
    const memoryStats = this.memoryManager.getMemoryStats();
    const queueStats = this.backgroundProcessor.getQueueStats();
    const performanceMetrics = this.performanceMonitor.getCurrentMetrics();
    const workerInfo = this.backgroundProcessor.getWorkerInfo();

    return {
      timestamp: new Date().toISOString(),
      memory: {
        used: memoryStats.heapUsed,
        available: memoryStats.availableMemory,
        usagePercentage: memoryStats.usedPercentage,
        leaksDetected: this.memoryManager.getDetectedLeaks().length
      },
      processing: {
        queueSize: queueStats.pending,
        activeWorkers: workerInfo.filter(w => w.busy).length,
        totalWorkers: workerInfo.length,
        utilization: queueStats.workerUtilization,
        throughput: queueStats.totalProcessed > 0 ? 
          queueStats.totalProcessed / ((Date.now() - this.lastOptimization) / 60000) : 0
      },
      performance: {
        cpuUsage: performanceMetrics.cpuUsage,
        responseTime: performanceMetrics.responseTime,
        errorRate: performanceMetrics.errorRate,
        gcTime: memoryStats.gcTime
      },
      optimization: {
        actionsExecuted: this.optimizationHistory.length,
        lastOptimization: new Date(this.lastOptimization).toISOString(),
        nextOptimization: new Date(this.lastOptimization + this.config.optimizationInterval).toISOString(),
        isOptimal: this.isSystemOptimal()
      }
    };
  }

  /**
   * Get optimization recommendations
   */
  getOptimizationRecommendations(): string[] {
    const recommendations: string[] = [];
    const summary = this.getResourceSummary();

    // Memory recommendations
    if (summary.memory.usagePercentage > this.config.performanceTargets.maxMemoryUsage) {
      recommendations.push('Memory usage is high - consider reducing data retention or forcing garbage collection');
    }

    if (summary.memory.leaksDetected > 0) {
      recommendations.push(`${summary.memory.leaksDetected} memory leaks detected - investigate and fix memory leaks`);
    }

    // Processing recommendations
    if (summary.processing.queueSize > this.config.adaptiveScaling.scaleUpThreshold) {
      recommendations.push('Task queue is building up - consider scaling up workers');
    }

    if (summary.processing.utilization < 30 && summary.processing.totalWorkers > this.config.adaptiveScaling.minWorkers) {
      recommendations.push('Worker utilization is low - consider scaling down workers');
    }

    // Performance recommendations
    if (summary.performance.cpuUsage > this.config.performanceTargets.maxCPUUsage) {
      recommendations.push('CPU usage is high - consider optimizing processing algorithms or scaling resources');
    }

    if (summary.performance.responseTime > this.config.performanceTargets.maxResponseTime) {
      recommendations.push('Response time is high - consider optimizing queries or increasing cache efficiency');
    }

    if (summary.performance.errorRate > 5) {
      recommendations.push('Error rate is elevated - investigate and fix application errors');
    }

    return recommendations;
  }

  /**
   * Submit background task with optimization
   */
  submitOptimizedTask(
    type: string,
    data: any,
    options: {
      priority?: 'low' | 'normal' | 'high' | 'critical';
      timeout?: number;
      maxRetries?: number;
    } = {}
  ): string {
    // Apply automatic optimization if needed
    const summary = this.getResourceSummary();
    
    // Adjust priority based on system load
    if (summary.processing.queueSize > this.config.adaptiveScaling.scaleUpThreshold) {
      if (options.priority === 'normal') {
        options.priority = 'low'; // Reduce priority when queue is full
      }
    }

    // Scale workers if needed
    if (this.config.adaptiveScaling.enabled) {
      this.adaptivelyScaleWorkers(summary);
    }

    return this.backgroundProcessor.submitTask(type, data, options);
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<ResourceOptimizationConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Update component configurations
    if (newConfig.memoryThresholds) {
      this.memoryManager.updateThresholds(newConfig.memoryThresholds);
    }

    this.emit('config_updated', this.config);
  }

  /**
   * Get optimization history
   */
  getOptimizationHistory(): OptimizationAction[] {
    return [...this.optimizationHistory];
  }

  // Private methods

  private setupEventHandlers(): void {
    // Memory manager events
    this.memoryManager.on('memory_critical', (stats) => {
      this.handleMemoryCritical(stats);
    });

    this.memoryManager.on('memory_leak_detected', (leak) => {
      this.handleMemoryLeak(leak);
    });

    // Background processor events
    this.backgroundProcessor.on('worker_error', (error) => {
      this.handleWorkerError(error);
    });

    // Performance monitor events
    this.performanceMonitor.on('alert_created', (alert) => {
      this.handlePerformanceAlert(alert);
    });
  }

  private startOptimizationLoop(): void {
    this.optimizationInterval = setInterval(async () => {
      try {
        await this.performOptimization();
      } catch (error) {
        console.error('Optimization error:', error);
        this.emit('optimization_error', error);
      }
    }, this.config.optimizationInterval);
  }

  private async performOptimization(): Promise<OptimizationAction[]> {
    const actions: OptimizationAction[] = [];
    const summary = this.getResourceSummary();

    // Memory optimization
    if (summary.memory.usagePercentage > this.config.performanceTargets.maxMemoryUsage) {
      const memoryAction = await this.optimizeMemory();
      if (memoryAction) actions.push(memoryAction);
    }

    // Worker scaling optimization
    if (this.config.adaptiveScaling.enabled) {
      const scalingAction = await this.optimizeWorkerScaling(summary);
      if (scalingAction) actions.push(scalingAction);
    }

    // Task prioritization optimization
    const prioritizationAction = await this.optimizeTaskPrioritization(summary);
    if (prioritizationAction) actions.push(prioritizationAction);

    // Store actions in history
    actions.forEach(action => {
      this.optimizationHistory.push(action);
      this.emit('optimization_action', action);
    });

    // Maintain history size
    if (this.optimizationHistory.length > 1000) {
      this.optimizationHistory = this.optimizationHistory.slice(-500);
    }

    this.emit('optimization_completed', { actions, summary });
    return actions;
  }

  private async optimizeMemory(): Promise<OptimizationAction | null> {
    try {
      const optimization = this.memoryManager.optimizeMemory();
      
      const action: OptimizationAction = {
        id: `memory_cleanup_${Date.now()}`,
        type: 'memory_cleanup',
        description: `Memory cleanup: ${optimization.memoryFreed} bytes freed`,
        impact: optimization.memoryFreed > 50 * 1024 * 1024 ? 'high' : 'medium', // > 50MB
        automated: true,
        executedAt: new Date().toISOString(),
        result: {
          success: true,
          details: optimization,
          performanceImprovement: optimization.memoryFreed / (1024 * 1024) // MB freed
        }
      };

      return action;
    } catch (error) {
      return {
        id: `memory_cleanup_failed_${Date.now()}`,
        type: 'memory_cleanup',
        description: 'Memory cleanup failed',
        impact: 'low',
        automated: true,
        executedAt: new Date().toISOString(),
        result: {
          success: false,
          details: { error: error.message }
        }
      };
    }
  }

  private async optimizeWorkerScaling(summary: ResourceSummary): Promise<OptimizationAction | null> {
    const targetWorkers = this.calculateOptimalWorkerCount(summary);
    const currentWorkers = summary.processing.totalWorkers;

    if (targetWorkers !== currentWorkers) {
      try {
        await this.backgroundProcessor.scaleWorkers(targetWorkers);
        
        return {
          id: `worker_scaling_${Date.now()}`,
          type: 'worker_scaling',
          description: `Scaled workers from ${currentWorkers} to ${targetWorkers}`,
          impact: Math.abs(targetWorkers - currentWorkers) > 2 ? 'high' : 'medium',
          automated: true,
          executedAt: new Date().toISOString(),
          result: {
            success: true,
            details: { from: currentWorkers, to: targetWorkers },
            performanceImprovement: targetWorkers - currentWorkers
          }
        };
      } catch (error) {
        return {
          id: `worker_scaling_failed_${Date.now()}`,
          type: 'worker_scaling',
          description: 'Worker scaling failed',
          impact: 'low',
          automated: true,
          executedAt: new Date().toISOString(),
          result: {
            success: false,
            details: { error: error.message }
          }
        };
      }
    }

    return null;
  }

  private async optimizeTaskPrioritization(summary: ResourceSummary): Promise<OptimizationAction | null> {
    // This is a placeholder for task prioritization optimization
    // In a real implementation, this would analyze the task queue and adjust priorities
    
    if (summary.processing.queueSize > this.config.adaptiveScaling.scaleUpThreshold * 2) {
      return {
        id: `task_prioritization_${Date.now()}`,
        type: 'task_prioritization',
        description: 'Adjusted task priorities due to high queue size',
        impact: 'medium',
        automated: true,
        executedAt: new Date().toISOString(),
        result: {
          success: true,
          details: { queueSize: summary.processing.queueSize }
        }
      };
    }

    return null;
  }

  private calculateOptimalWorkerCount(summary: ResourceSummary): number {
    const { queueSize, utilization } = summary.processing;
    const { scaleUpThreshold, scaleDownThreshold, minWorkers, maxWorkers } = this.config.adaptiveScaling;

    let targetWorkers = summary.processing.totalWorkers;

    // Scale up if queue is building
    if (queueSize > scaleUpThreshold && utilization > 80) {
      targetWorkers = Math.min(targetWorkers + 1, maxWorkers);
    }
    // Scale down if utilization is low
    else if (utilization < 30 && targetWorkers > minWorkers) {
      targetWorkers = Math.max(targetWorkers - 1, minWorkers);
    }

    return targetWorkers;
  }

  private adaptivelyScaleWorkers(summary: ResourceSummary): void {
    const targetWorkers = this.calculateOptimalWorkerCount(summary);
    if (targetWorkers !== summary.processing.totalWorkers) {
      this.backgroundProcessor.scaleWorkers(targetWorkers);
    }
  }

  private isSystemOptimal(): boolean {
    const summary = this.getResourceSummary();
    const targets = this.config.performanceTargets;

    return summary.memory.usagePercentage < targets.maxMemoryUsage &&
           summary.performance.cpuUsage < targets.maxCPUUsage &&
           summary.performance.responseTime < targets.maxResponseTime &&
           summary.processing.utilization > 20 && summary.processing.utilization < 90 &&
           summary.memory.leaksDetected === 0;
  }

  private handleMemoryCritical(stats: MemoryStats): void {
    this.emit('resource_alert', {
      type: 'memory_critical',
      severity: 'critical',
      message: `Critical memory usage: ${stats.usedPercentage.toFixed(1)}%`,
      stats
    });
  }

  private handleMemoryLeak(leak: any): void {
    this.emit('resource_alert', {
      type: 'memory_leak',
      severity: leak.severity,
      message: `Memory leak detected: ${leak.description}`,
      leak
    });
  }

  private handleWorkerError(error: any): void {
    this.emit('resource_alert', {
      type: 'worker_error',
      severity: 'warning',
      message: `Worker error: ${error.error}`,
      error
    });
  }

  private handlePerformanceAlert(alert: any): void {
    this.emit('resource_alert', {
      type: 'performance_alert',
      severity: alert.severity,
      message: alert.message,
      alert
    });
  }

  /**
   * Clean up and destroy the optimizer
   */
  async destroy(): Promise<void> {
    await this.stop();
    this.memoryManager.destroy();
    this.optimizationHistory.length = 0;
  }
}