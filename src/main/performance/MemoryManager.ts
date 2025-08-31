import { EventEmitter } from 'events';
import * as v8 from 'v8';

/**
 * Memory Usage Statistics
 */
export interface MemoryStats {
  heapUsed: number;
  heapTotal: number;
  heapLimit: number;
  external: number;
  arrayBuffers: number;
  rss: number; // Resident Set Size
  usedPercentage: number;
  availableMemory: number;
  gcCount: number;
  gcTime: number;
  fragmentationRatio: number;
}

/**
 * Memory Threshold Configuration
 */
export interface MemoryThresholds {
  warningLevel: number; // Percentage of heap limit
  criticalLevel: number; // Percentage of heap limit
  forceGCLevel: number; // Percentage of heap limit
  maxHeapSize: number; // Maximum heap size in MB
  enableAutoCleanup: boolean;
  monitoringInterval: number; // Milliseconds
}

/**
 * Memory Leak Detection
 */
export interface MemoryLeak {
  id: string;
  type: 'heap_growth' | 'external_growth' | 'gc_pressure' | 'buffer_accumulation';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  trend: number[]; // Memory usage trend
  detectedAt: string;
  estimatedLeakRate: number; // MB per minute
  affectedComponents: string[];
}

/**
 * Garbage Collection Statistics
 */
export interface GCStats {
  totalGCTime: number;
  gcCount: number;
  averageGCTime: number;
  lastGCType: string;
  lastGCDuration: number;
  heapBeforeGC: number;
  heapAfterGC: number;
  freedMemory: number;
}

/**
 * Memory Manager
 * Handles memory optimization, leak detection, and garbage collection monitoring
 */
export class MemoryManager extends EventEmitter {
  private thresholds: MemoryThresholds;
  private memoryHistory: MemoryStats[] = [];
  private detectedLeaks: MemoryLeak[] = [];
  private gcStats: GCStats;
  private monitoringInterval?: NodeJS.Timeout;
  private objectPools: Map<string, any[]> = new Map();
  private weakRefs: Set<WeakRef<any>> = new Set();
  private startTime: number = Date.now();
  private isMonitoring = false;

  constructor(thresholds?: Partial<MemoryThresholds>) {
    super();
    
    this.thresholds = {
      warningLevel: 70, // 70% of heap limit
      criticalLevel: 85, // 85% of heap limit
      forceGCLevel: 90, // 90% of heap limit
      maxHeapSize: 512, // 512 MB
      enableAutoCleanup: true,
      monitoringInterval: 5000, // 5 seconds
      ...thresholds
    };

    this.gcStats = {
      totalGCTime: 0,
      gcCount: 0,
      averageGCTime: 0,
      lastGCType: 'unknown',
      lastGCDuration: 0,
      heapBeforeGC: 0,
      heapAfterGC: 0,
      freedMemory: 0
    };

    this.setupGCMonitoring();
  }

  /**
   * Start memory monitoring
   */
  startMonitoring(): void {
    if (this.isMonitoring) return;

    this.isMonitoring = true;
    this.monitoringInterval = setInterval(() => {
      this.checkMemoryUsage();
    }, this.thresholds.monitoringInterval);

    this.emit('monitoring_started');
  }

  /**
   * Stop memory monitoring
   */
  stopMonitoring(): void {
    if (!this.isMonitoring) return;

    this.isMonitoring = false;
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = undefined;
    }

    this.emit('monitoring_stopped');
  }

  /**
   * Get current memory statistics
   */
  getMemoryStats(): MemoryStats {
    const memUsage = process.memoryUsage();
    const heapStats = v8.getHeapStatistics();
    
    const stats: MemoryStats = {
      heapUsed: memUsage.heapUsed,
      heapTotal: memUsage.heapTotal,
      heapLimit: heapStats.heap_size_limit,
      external: memUsage.external,
      arrayBuffers: memUsage.arrayBuffers,
      rss: memUsage.rss,
      usedPercentage: (memUsage.heapUsed / heapStats.heap_size_limit) * 100,
      availableMemory: heapStats.heap_size_limit - memUsage.heapUsed,
      gcCount: this.gcStats.gcCount,
      gcTime: this.gcStats.totalGCTime,
      fragmentationRatio: this.calculateFragmentationRatio(memUsage, heapStats)
    };

    return stats;
  }

  /**
   * Get memory usage history
   */
  getMemoryHistory(): MemoryStats[] {
    return [...this.memoryHistory];
  }

  /**
   * Get detected memory leaks
   */
  getDetectedLeaks(): MemoryLeak[] {
    return [...this.detectedLeaks];
  }

  /**
   * Get garbage collection statistics
   */
  getGCStats(): GCStats {
    return { ...this.gcStats };
  }

  /**
   * Force garbage collection
   */
  forceGC(): boolean {
    try {
      if (global.gc) {
        const beforeStats = this.getMemoryStats();
        global.gc();
        const afterStats = this.getMemoryStats();
        
        this.emit('gc_forced', {
          before: beforeStats,
          after: afterStats,
          freed: beforeStats.heapUsed - afterStats.heapUsed
        });
        
        return true;
      } else {
        console.warn('Garbage collection not exposed. Run with --expose-gc flag.');
        return false;
      }
    } catch (error) {
      console.error('Error forcing garbage collection:', error);
      return false;
    }
  }

  /**
   * Create an object pool for reusing objects
   */
  createObjectPool<T>(
    poolName: string,
    factory: () => T,
    resetFn?: (obj: T) => void,
    maxSize: number = 100
  ): {
    acquire: () => T;
    release: (obj: T) => void;
    size: () => number;
    clear: () => void;
  } {
    if (!this.objectPools.has(poolName)) {
      this.objectPools.set(poolName, []);
    }

    const pool = this.objectPools.get(poolName)!;

    return {
      acquire: (): T => {
        if (pool.length > 0) {
          return pool.pop();
        }
        return factory();
      },

      release: (obj: T): void => {
        if (pool.length < maxSize) {
          if (resetFn) {
            resetFn(obj);
          }
          pool.push(obj);
        }
      },

      size: (): number => pool.length,

      clear: (): void => {
        pool.length = 0;
      }
    };
  }

  /**
   * Register a weak reference for cleanup
   */
  registerWeakRef<T extends object>(obj: T, cleanupFn?: () => void): WeakRef<T> {
    const weakRef = new WeakRef(obj);
    this.weakRefs.add(weakRef);

    if (cleanupFn) {
      // Register cleanup function to be called when object is garbage collected
      const registry = new FinalizationRegistry(cleanupFn);
      registry.register(obj, undefined);
    }

    return weakRef;
  }

  /**
   * Clean up weak references
   */
  cleanupWeakRefs(): number {
    let cleanedCount = 0;
    const toRemove: WeakRef<any>[] = [];

    for (const weakRef of this.weakRefs) {
      if (weakRef.deref() === undefined) {
        toRemove.push(weakRef);
        cleanedCount++;
      }
    }

    toRemove.forEach(ref => this.weakRefs.delete(ref));
    return cleanedCount;
  }

  /**
   * Optimize memory usage
   */
  optimizeMemory(): {
    gcForced: boolean;
    poolsCleared: number;
    weakRefsCleared: number;
    memoryFreed: number;
  } {
    const beforeStats = this.getMemoryStats();
    
    // Force garbage collection
    const gcForced = this.forceGC();
    
    // Clear object pools if memory is critical
    let poolsCleared = 0;
    if (beforeStats.usedPercentage > this.thresholds.criticalLevel) {
      for (const [poolName, pool] of this.objectPools) {
        pool.length = 0;
        poolsCleared++;
      }
    }
    
    // Clean up weak references
    const weakRefsCleared = this.cleanupWeakRefs();
    
    const afterStats = this.getMemoryStats();
    const memoryFreed = beforeStats.heapUsed - afterStats.heapUsed;

    this.emit('memory_optimized', {
      gcForced,
      poolsCleared,
      weakRefsCleared,
      memoryFreed,
      before: beforeStats,
      after: afterStats
    });

    return {
      gcForced,
      poolsCleared,
      weakRefsCleared,
      memoryFreed
    };
  }

  /**
   * Detect memory leaks
   */
  detectMemoryLeaks(): MemoryLeak[] {
    if (this.memoryHistory.length < 10) {
      return []; // Need more data points
    }

    const newLeaks: MemoryLeak[] = [];
    const recentHistory = this.memoryHistory.slice(-10);
    
    // Check for consistent heap growth
    const heapGrowthLeak = this.detectHeapGrowthLeak(recentHistory);
    if (heapGrowthLeak) {
      newLeaks.push(heapGrowthLeak);
    }

    // Check for external memory growth
    const externalGrowthLeak = this.detectExternalMemoryLeak(recentHistory);
    if (externalGrowthLeak) {
      newLeaks.push(externalGrowthLeak);
    }

    // Check for GC pressure
    const gcPressureLeak = this.detectGCPressure(recentHistory);
    if (gcPressureLeak) {
      newLeaks.push(gcPressureLeak);
    }

    // Check for buffer accumulation
    const bufferLeak = this.detectBufferAccumulation(recentHistory);
    if (bufferLeak) {
      newLeaks.push(bufferLeak);
    }

    // Add new leaks to detected leaks
    newLeaks.forEach(leak => {
      this.detectedLeaks.push(leak);
      this.emit('memory_leak_detected', leak);
    });

    return newLeaks;
  }

  /**
   * Get memory optimization recommendations
   */
  getOptimizationRecommendations(): string[] {
    const recommendations: string[] = [];
    const currentStats = this.getMemoryStats();

    if (currentStats.usedPercentage > this.thresholds.warningLevel) {
      recommendations.push('Memory usage is high - consider reducing data retention or increasing heap size');
    }

    if (currentStats.fragmentationRatio > 0.3) {
      recommendations.push('High memory fragmentation detected - consider forcing garbage collection');
    }

    if (this.gcStats.averageGCTime > 100) {
      recommendations.push('Garbage collection taking too long - optimize object lifecycle management');
    }

    if (this.detectedLeaks.length > 0) {
      recommendations.push(`${this.detectedLeaks.length} memory leaks detected - investigate and fix memory leaks`);
    }

    const poolsSize = Array.from(this.objectPools.values()).reduce((sum, pool) => sum + pool.length, 0);
    if (poolsSize > 1000) {
      recommendations.push('Object pools are large - consider reducing pool sizes or clearing unused pools');
    }

    return recommendations;
  }

  /**
   * Update memory thresholds
   */
  updateThresholds(newThresholds: Partial<MemoryThresholds>): void {
    this.thresholds = { ...this.thresholds, ...newThresholds };
    this.emit('thresholds_updated', this.thresholds);
  }

  // Private methods

  private setupGCMonitoring(): void {
    // Monitor garbage collection events if available
    if (process.versions.node) {
      // Add GC event listeners if supported
      process.on('warning', (warning) => {
        if (warning.name === 'DeprecationWarning' || warning.name === 'MaxListenersExceededWarning') {
          // Handle memory-related warnings
          this.emit('memory_warning', warning);
        }
      });
    }
  }

  private checkMemoryUsage(): void {
    const stats = this.getMemoryStats();
    
    // Store in history
    this.memoryHistory.push(stats);
    
    // Maintain history size (keep last 288 entries = 24 hours at 5-second intervals)
    if (this.memoryHistory.length > 288) {
      this.memoryHistory = this.memoryHistory.slice(-288);
    }

    // Check thresholds
    if (stats.usedPercentage > this.thresholds.criticalLevel) {
      this.emit('memory_critical', stats);
      
      if (this.thresholds.enableAutoCleanup) {
        this.optimizeMemory();
      }
    } else if (stats.usedPercentage > this.thresholds.warningLevel) {
      this.emit('memory_warning', stats);
    }

    // Force GC if above force GC level
    if (stats.usedPercentage > this.thresholds.forceGCLevel) {
      this.forceGC();
    }

    // Detect memory leaks
    this.detectMemoryLeaks();

    this.emit('memory_stats', stats);
  }

  private calculateFragmentationRatio(memUsage: NodeJS.MemoryUsage, heapStats: v8.HeapStatistics): number {
    // Calculate fragmentation as the ratio of unused heap space to total heap
    const totalAllocated = heapStats.total_heap_size;
    const actuallyUsed = memUsage.heapUsed;
    const wasted = totalAllocated - actuallyUsed;
    return totalAllocated > 0 ? wasted / totalAllocated : 0;
  }

  private detectHeapGrowthLeak(history: MemoryStats[]): MemoryLeak | null {
    const heapSizes = history.map(h => h.heapUsed);
    const trend = this.calculateTrend(heapSizes);
    const growthRate = this.calculateGrowthRate(heapSizes);

    if (trend > 0.8 && growthRate > 1) { // Consistent growth > 1 MB/min
      return {
        id: `heap_growth_${Date.now()}`,
        type: 'heap_growth',
        severity: growthRate > 5 ? 'critical' : growthRate > 2 ? 'high' : 'medium',
        description: `Heap memory growing consistently at ${growthRate.toFixed(2)} MB/min`,
        trend: heapSizes,
        detectedAt: new Date().toISOString(),
        estimatedLeakRate: growthRate,
        affectedComponents: ['heap']
      };
    }

    return null;
  }

  private detectExternalMemoryLeak(history: MemoryStats[]): MemoryLeak | null {
    const externalSizes = history.map(h => h.external);
    const trend = this.calculateTrend(externalSizes);
    const growthRate = this.calculateGrowthRate(externalSizes);

    if (trend > 0.7 && growthRate > 0.5) {
      return {
        id: `external_growth_${Date.now()}`,
        type: 'external_growth',
        severity: growthRate > 2 ? 'high' : 'medium',
        description: `External memory growing at ${growthRate.toFixed(2)} MB/min`,
        trend: externalSizes,
        detectedAt: new Date().toISOString(),
        estimatedLeakRate: growthRate,
        affectedComponents: ['external', 'buffers']
      };
    }

    return null;
  }

  private detectGCPressure(history: MemoryStats[]): MemoryLeak | null {
    const gcCounts = history.map(h => h.gcCount);
    const recentGCs = gcCounts[gcCounts.length - 1] - gcCounts[Math.max(0, gcCounts.length - 5)];
    
    if (recentGCs > 20) { // More than 20 GCs in recent history
      return {
        id: `gc_pressure_${Date.now()}`,
        type: 'gc_pressure',
        severity: recentGCs > 50 ? 'critical' : 'high',
        description: `High GC pressure: ${recentGCs} collections in recent period`,
        trend: gcCounts,
        detectedAt: new Date().toISOString(),
        estimatedLeakRate: 0,
        affectedComponents: ['gc', 'performance']
      };
    }

    return null;
  }

  private detectBufferAccumulation(history: MemoryStats[]): MemoryLeak | null {
    const bufferSizes = history.map(h => h.arrayBuffers);
    const trend = this.calculateTrend(bufferSizes);
    const growthRate = this.calculateGrowthRate(bufferSizes);

    if (trend > 0.8 && growthRate > 0.5) {
      return {
        id: `buffer_accumulation_${Date.now()}`,
        type: 'buffer_accumulation',
        severity: growthRate > 2 ? 'high' : 'medium',
        description: `ArrayBuffer accumulation at ${growthRate.toFixed(2)} MB/min`,
        trend: bufferSizes,
        detectedAt: new Date().toISOString(),
        estimatedLeakRate: growthRate,
        affectedComponents: ['buffers', 'arrayBuffers']
      };
    }

    return null;
  }

  private calculateTrend(values: number[]): number {
    if (values.length < 2) return 0;
    
    // Simple linear correlation coefficient
    const n = values.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const y = values;
    
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumYY = y.reduce((sum, yi) => sum + yi * yi, 0);
    
    const correlation = (n * sumXY - sumX * sumY) / 
                       Math.sqrt((n * sumXX - sumX * sumX) * (n * sumYY - sumY * sumY));
    
    return isNaN(correlation) ? 0 : correlation;
  }

  private calculateGrowthRate(values: number[]): number {
    if (values.length < 2) return 0;
    
    const first = values[0];
    const last = values[values.length - 1];
    const timePeriodMinutes = (values.length - 1) * (this.thresholds.monitoringInterval / 60000);
    
    if (timePeriodMinutes === 0) return 0;
    
    const growthMB = (last - first) / (1024 * 1024); // Convert to MB
    return growthMB / timePeriodMinutes; // MB per minute
  }

  /**
   * Clean up and destroy the memory manager
   */
  destroy(): void {
    this.stopMonitoring();
    this.objectPools.clear();
    this.weakRefs.clear();
    this.memoryHistory.length = 0;
    this.detectedLeaks.length = 0;
  }
}