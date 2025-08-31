import { EventEmitter } from 'events';
import { Worker } from 'worker_threads';
import * as path from 'path';
import * as os from 'os';

/**
 * Background Task Definition
 */
export interface BackgroundTask {
  id: string;
  type: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  data: any;
  timeout?: number;
  retryCount?: number;
  maxRetries?: number;
  createdAt: string;
  scheduledFor?: string; // For delayed execution
  dependencies?: string[]; // Task IDs this task depends on
}

/**
 * Task Result
 */
export interface TaskResult {
  taskId: string;
  success: boolean;
  result?: any;
  error?: string;
  executionTime: number;
  completedAt: string;
  workerId?: number;
}

/**
 * Worker Pool Configuration
 */
export interface WorkerPoolConfig {
  minWorkers: number;
  maxWorkers: number;
  idleTimeout: number; // Milliseconds before idle worker is terminated
  taskTimeout: number; // Default task timeout
  enableResourceMonitoring: boolean;
  workerScriptPath?: string;
}

/**
 * Task Queue Statistics
 */
export interface QueueStats {
  pending: number;
  running: number;
  completed: number;
  failed: number;
  totalProcessed: number;
  averageExecutionTime: number;
  queueWaitTime: number;
  workerUtilization: number;
}

/**
 * Worker Information
 */
interface WorkerInfo {
  id: number;
  worker: Worker;
  busy: boolean;
  currentTask?: string;
  startTime: number;
  lastUsed: number;
  tasksCompleted: number;
  cpuUsage: number;
  memoryUsage: number;
}

/**
 * Background Processing Manager
 * Manages worker threads, task queues, and background processing optimization
 */
export class BackgroundProcessingManager extends EventEmitter {
  private config: WorkerPoolConfig;
  private workers: Map<number, WorkerInfo> = new Map();
  private taskQueue: BackgroundTask[] = [];
  private runningTasks: Map<string, BackgroundTask> = new Map();
  private completedTasks: Map<string, TaskResult> = new Map();
  private failedTasks: Map<string, TaskResult> = new Map();
  private nextWorkerId = 1;
  private nextTaskId = 1;
  private isStarted = false;
  private processingInterval?: NodeJS.Timeout;
  private workerCleanupInterval?: NodeJS.Timeout;
  private taskScheduler?: NodeJS.Timeout;

  constructor(config?: Partial<WorkerPoolConfig>) {
    super();
    
    this.config = {
      minWorkers: Math.max(1, Math.floor(os.cpus().length / 2)),
      maxWorkers: os.cpus().length,
      idleTimeout: 30000, // 30 seconds
      taskTimeout: 60000, // 1 minute
      enableResourceMonitoring: true,
      ...config
    };
  }

  /**
   * Start the background processing manager
   */
  async start(): Promise<void> {
    if (this.isStarted) return;

    this.isStarted = true;
    
    // Create initial worker pool
    await this.createInitialWorkers();
    
    // Start processing tasks
    this.startTaskProcessing();
    
    // Start worker cleanup
    this.startWorkerCleanup();
    
    // Start task scheduler
    this.startTaskScheduler();
    
    this.emit('manager_started', {
      workers: this.workers.size,
      config: this.config
    });
  }

  /**
   * Stop the background processing manager
   */
  async stop(): Promise<void> {
    if (!this.isStarted) return;

    this.isStarted = false;
    
    // Stop intervals
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
    }
    if (this.workerCleanupInterval) {
      clearInterval(this.workerCleanupInterval);
    }
    if (this.taskScheduler) {
      clearInterval(this.taskScheduler);
    }
    
    // Terminate all workers
    await this.terminateAllWorkers();
    
    this.emit('manager_stopped');
  }

  /**
   * Submit a background task
   */
  submitTask(
    type: string,
    data: any,
    options: {
      priority?: BackgroundTask['priority'];
      timeout?: number;
      maxRetries?: number;
      scheduledFor?: string;
      dependencies?: string[];
    } = {}
  ): string {
    const taskId = `task_${this.nextTaskId++}_${Date.now()}`;
    
    const task: BackgroundTask = {
      id: taskId,
      type,
      data,
      priority: options.priority || 'normal',
      timeout: options.timeout || this.config.taskTimeout,
      retryCount: 0,
      maxRetries: options.maxRetries || 3,
      createdAt: new Date().toISOString(),
      scheduledFor: options.scheduledFor,
      dependencies: options.dependencies
    };

    // Add to queue if not scheduled for future
    if (!options.scheduledFor || new Date(options.scheduledFor) <= new Date()) {
      this.addTaskToQueue(task);
    } else {
      // Will be added by task scheduler when time comes
      this.scheduleTask(task);
    }

    this.emit('task_submitted', { taskId, type, priority: task.priority });
    return taskId;
  }

  /**
   * Submit multiple tasks at once
   */
  submitBatch(tasks: Array<{
    type: string;
    data: any;
    priority?: BackgroundTask['priority'];
    timeout?: number;
    dependencies?: string[];
  }>): string[] {
    return tasks.map(task => this.submitTask(
      task.type,
      task.data,
      {
        priority: task.priority,
        timeout: task.timeout,
        dependencies: task.dependencies
      }
    ));
  }

  /**
   * Cancel a pending task
   */
  cancelTask(taskId: string): boolean {
    // Remove from queue if pending
    const queueIndex = this.taskQueue.findIndex(task => task.id === taskId);
    if (queueIndex >= 0) {
      this.taskQueue.splice(queueIndex, 1);
      this.emit('task_cancelled', { taskId, reason: 'cancelled_by_user' });
      return true;
    }

    // Cancel running task
    if (this.runningTasks.has(taskId)) {
      const task = this.runningTasks.get(taskId)!;
      this.runningTasks.delete(taskId);
      
      // Find worker and terminate task
      for (const [workerId, workerInfo] of this.workers) {
        if (workerInfo.currentTask === taskId) {
          workerInfo.worker.postMessage({ action: 'cancel', taskId });
          workerInfo.busy = false;
          workerInfo.currentTask = undefined;
          break;
        }
      }
      
      this.emit('task_cancelled', { taskId, reason: 'cancelled_by_user' });
      return true;
    }

    return false;
  }

  /**
   * Get task status
   */
  getTaskStatus(taskId: string): {
    status: 'pending' | 'running' | 'completed' | 'failed' | 'not_found';
    task?: BackgroundTask;
    result?: TaskResult;
  } {
    // Check if pending
    const pendingTask = this.taskQueue.find(task => task.id === taskId);
    if (pendingTask) {
      return { status: 'pending', task: pendingTask };
    }

    // Check if running
    const runningTask = this.runningTasks.get(taskId);
    if (runningTask) {
      return { status: 'running', task: runningTask };
    }

    // Check if completed
    const completedResult = this.completedTasks.get(taskId);
    if (completedResult) {
      return { status: 'completed', result: completedResult };
    }

    // Check if failed
    const failedResult = this.failedTasks.get(taskId);
    if (failedResult) {
      return { status: 'failed', result: failedResult };
    }

    return { status: 'not_found' };
  }

  /**
   * Get queue statistics
   */
  getQueueStats(): QueueStats {
    const totalCompleted = this.completedTasks.size;
    const totalFailed = this.failedTasks.size;
    const totalProcessed = totalCompleted + totalFailed;

    // Calculate average execution time
    let totalExecutionTime = 0;
    for (const result of this.completedTasks.values()) {
      totalExecutionTime += result.executionTime;
    }
    const averageExecutionTime = totalCompleted > 0 ? totalExecutionTime / totalCompleted : 0;

    // Calculate worker utilization
    const busyWorkers = Array.from(this.workers.values()).filter(w => w.busy).length;
    const workerUtilization = this.workers.size > 0 ? (busyWorkers / this.workers.size) * 100 : 0;

    return {
      pending: this.taskQueue.length,
      running: this.runningTasks.size,
      completed: totalCompleted,
      failed: totalFailed,
      totalProcessed,
      averageExecutionTime,
      queueWaitTime: this.calculateAverageQueueWaitTime(),
      workerUtilization
    };
  }

  /**
   * Get worker information
   */
  getWorkerInfo(): Array<{
    id: number;
    busy: boolean;
    currentTask?: string;
    uptime: number;
    tasksCompleted: number;
    cpuUsage: number;
    memoryUsage: number;
  }> {
    const now = Date.now();
    return Array.from(this.workers.values()).map(worker => ({
      id: worker.id,
      busy: worker.busy,
      currentTask: worker.currentTask,
      uptime: now - worker.startTime,
      tasksCompleted: worker.tasksCompleted,
      cpuUsage: worker.cpuUsage,
      memoryUsage: worker.memoryUsage
    }));
  }

  /**
   * Scale worker pool
   */
  async scaleWorkers(targetCount: number): Promise<void> {
    targetCount = Math.max(this.config.minWorkers, Math.min(targetCount, this.config.maxWorkers));
    
    const currentCount = this.workers.size;
    
    if (targetCount > currentCount) {
      // Add workers
      const workersToAdd = targetCount - currentCount;
      for (let i = 0; i < workersToAdd; i++) {
        await this.createWorker();
      }
    } else if (targetCount < currentCount) {
      // Remove workers
      const workersToRemove = currentCount - targetCount;
      await this.removeIdleWorkers(workersToRemove);
    }

    this.emit('workers_scaled', { from: currentCount, to: this.workers.size });
  }

  /**
   * Register a task processor
   */
  registerTaskProcessor(taskType: string, processorPath: string): void {
    // This would register custom task processors
    // For now, we'll emit an event for external handling
    this.emit('processor_registered', { taskType, processorPath });
  }

  // Private methods

  private async createInitialWorkers(): Promise<void> {
    for (let i = 0; i < this.config.minWorkers; i++) {
      await this.createWorker();
    }
  }

  private async createWorker(): Promise<WorkerInfo> {
    const workerId = this.nextWorkerId++;
    const workerScript = this.config.workerScriptPath || path.join(__dirname, 'worker.js');
    
    try {
      const worker = new Worker(workerScript, {
        workerData: { workerId, config: this.config }
      });

      const workerInfo: WorkerInfo = {
        id: workerId,
        worker,
        busy: false,
        startTime: Date.now(),
        lastUsed: Date.now(),
        tasksCompleted: 0,
        cpuUsage: 0,
        memoryUsage: 0
      };

      // Set up worker event handlers
      worker.on('message', (message) => {
        this.handleWorkerMessage(workerId, message);
      });

      worker.on('error', (error) => {
        this.handleWorkerError(workerId, error);
      });

      worker.on('exit', (code) => {
        this.handleWorkerExit(workerId, code);
      });

      this.workers.set(workerId, workerInfo);
      this.emit('worker_created', { workerId, totalWorkers: this.workers.size });
      
      return workerInfo;
    } catch (error) {
      console.error(`Failed to create worker ${workerId}:`, error);
      throw error;
    }
  }

  private async terminateWorker(workerId: number): Promise<void> {
    const workerInfo = this.workers.get(workerId);
    if (!workerInfo) return;

    try {
      await workerInfo.worker.terminate();
    } catch (error) {
      console.error(`Error terminating worker ${workerId}:`, error);
    } finally {
      this.workers.delete(workerId);
      this.emit('worker_terminated', { workerId, totalWorkers: this.workers.size });
    }
  }

  private async terminateAllWorkers(): Promise<void> {
    const terminationPromises = Array.from(this.workers.keys()).map(workerId =>
      this.terminateWorker(workerId)
    );
    await Promise.all(terminationPromises);
  }

  private addTaskToQueue(task: BackgroundTask): void {
    // Insert task based on priority
    const priorityOrder = { critical: 0, high: 1, normal: 2, low: 3 };
    const taskPriority = priorityOrder[task.priority];
    
    let insertIndex = this.taskQueue.length;
    for (let i = 0; i < this.taskQueue.length; i++) {
      const queuedTaskPriority = priorityOrder[this.taskQueue[i].priority];
      if (taskPriority < queuedTaskPriority) {
        insertIndex = i;
        break;
      }
    }
    
    this.taskQueue.splice(insertIndex, 0, task);
  }

  private scheduleTask(task: BackgroundTask): void {
    // This is a simple implementation - in production, you might use a more sophisticated scheduler
    if (task.scheduledFor) {
      const delay = new Date(task.scheduledFor).getTime() - Date.now();
      if (delay > 0) {
        setTimeout(() => {
          this.addTaskToQueue(task);
        }, delay);
      } else {
        this.addTaskToQueue(task);
      }
    }
  }

  private startTaskProcessing(): void {
    this.processingInterval = setInterval(() => {
      this.processNextTask();
    }, 100); // Check every 100ms
  }

  private startWorkerCleanup(): void {
    this.workerCleanupInterval = setInterval(() => {
      this.cleanupIdleWorkers();
    }, 10000); // Check every 10 seconds
  }

  private startTaskScheduler(): void {
    this.taskScheduler = setInterval(() => {
      // Process any scheduled tasks that are now due
      // This is a placeholder - real implementation would be more sophisticated
    }, 1000); // Check every second
  }

  private async processNextTask(): Promise<void> {
    if (this.taskQueue.length === 0) return;

    // Find available worker
    const availableWorker = this.findAvailableWorker();
    if (!availableWorker) {
      // Try to create new worker if under max limit
      if (this.workers.size < this.config.maxWorkers) {
        try {
          await this.createWorker();
          return this.processNextTask(); // Try again with new worker
        } catch (error) {
          console.error('Failed to create worker for task processing:', error);
        }
      }
      return; // No workers available
    }

    // Get next task
    const task = this.taskQueue.shift();
    if (!task) return;

    // Check dependencies
    if (task.dependencies && !this.areDependenciesMet(task.dependencies)) {
      // Put task back and try later
      this.taskQueue.unshift(task);
      return;
    }

    // Assign task to worker
    this.assignTaskToWorker(availableWorker, task);
  }

  private findAvailableWorker(): WorkerInfo | null {
    for (const workerInfo of this.workers.values()) {
      if (!workerInfo.busy) {
        return workerInfo;
      }
    }
    return null;
  }

  private areDependenciesMet(dependencies: string[]): boolean {
    return dependencies.every(depId => this.completedTasks.has(depId));
  }

  private assignTaskToWorker(workerInfo: WorkerInfo, task: BackgroundTask): void {
    workerInfo.busy = true;
    workerInfo.currentTask = task.id;
    workerInfo.lastUsed = Date.now();
    
    this.runningTasks.set(task.id, task);
    
    // Send task to worker
    workerInfo.worker.postMessage({
      action: 'execute',
      task: {
        id: task.id,
        type: task.type,
        data: task.data,
        timeout: task.timeout
      }
    });

    this.emit('task_started', { taskId: task.id, workerId: workerInfo.id });
  }

  private handleWorkerMessage(workerId: number, message: any): void {
    const workerInfo = this.workers.get(workerId);
    if (!workerInfo) return;

    switch (message.type) {
      case 'task_completed':
        this.handleTaskCompleted(workerId, message);
        break;
      case 'task_failed':
        this.handleTaskFailed(workerId, message);
        break;
      case 'resource_update':
        this.handleResourceUpdate(workerId, message);
        break;
    }
  }

  private handleTaskCompleted(workerId: number, message: any): void {
    const workerInfo = this.workers.get(workerId);
    if (!workerInfo) return;

    const taskId = message.taskId;
    const task = this.runningTasks.get(taskId);
    if (!task) return;

    // Create result
    const result: TaskResult = {
      taskId,
      success: true,
      result: message.result,
      executionTime: message.executionTime,
      completedAt: new Date().toISOString(),
      workerId
    };

    // Update state
    this.runningTasks.delete(taskId);
    this.completedTasks.set(taskId, result);
    workerInfo.busy = false;
    workerInfo.currentTask = undefined;
    workerInfo.tasksCompleted++;

    this.emit('task_completed', result);
  }

  private handleTaskFailed(workerId: number, message: any): void {
    const workerInfo = this.workers.get(workerId);
    if (!workerInfo) return;

    const taskId = message.taskId;
    const task = this.runningTasks.get(taskId);
    if (!task) return;

    // Check if we should retry
    if (task.retryCount < (task.maxRetries || 3)) {
      task.retryCount++;
      this.runningTasks.delete(taskId);
      this.addTaskToQueue(task);
      this.emit('task_retried', { taskId, retryCount: task.retryCount });
    } else {
      // Create failed result
      const result: TaskResult = {
        taskId,
        success: false,
        error: message.error,
        executionTime: message.executionTime || 0,
        completedAt: new Date().toISOString(),
        workerId
      };

      this.runningTasks.delete(taskId);
      this.failedTasks.set(taskId, result);
      this.emit('task_failed', result);
    }

    workerInfo.busy = false;
    workerInfo.currentTask = undefined;
  }

  private handleResourceUpdate(workerId: number, message: any): void {
    const workerInfo = this.workers.get(workerId);
    if (workerInfo) {
      workerInfo.cpuUsage = message.cpuUsage || 0;
      workerInfo.memoryUsage = message.memoryUsage || 0;
    }
  }

  private handleWorkerError(workerId: number, error: Error): void {
    console.error(`Worker ${workerId} error:`, error);
    this.emit('worker_error', { workerId, error: error.message });
    
    // Restart worker if it was handling a task
    const workerInfo = this.workers.get(workerId);
    if (workerInfo && workerInfo.currentTask) {
      this.handleTaskFailed(workerId, {
        taskId: workerInfo.currentTask,
        error: error.message
      });
    }
  }

  private handleWorkerExit(workerId: number, code: number): void {
    console.log(`Worker ${workerId} exited with code ${code}`);
    this.workers.delete(workerId);
    this.emit('worker_exited', { workerId, exitCode: code });
  }

  private async cleanupIdleWorkers(): Promise<void> {
    const now = Date.now();
    const workersToRemove: number[] = [];

    for (const [workerId, workerInfo] of this.workers) {
      const idleTime = now - workerInfo.lastUsed;
      if (!workerInfo.busy && 
          idleTime > this.config.idleTimeout && 
          this.workers.size > this.config.minWorkers) {
        workersToRemove.push(workerId);
      }
    }

    for (const workerId of workersToRemove) {
      await this.terminateWorker(workerId);
    }
  }

  private async removeIdleWorkers(count: number): Promise<void> {
    const idleWorkers = Array.from(this.workers.values())
      .filter(w => !w.busy)
      .sort((a, b) => a.lastUsed - b.lastUsed); // Oldest first

    const workersToRemove = idleWorkers.slice(0, count);
    for (const worker of workersToRemove) {
      await this.terminateWorker(worker.id);
    }
  }

  private calculateAverageQueueWaitTime(): number {
    // This would require tracking when tasks were added to queue
    // For now, return a placeholder
    return 0;
  }
}