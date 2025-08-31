import { EventEmitter } from 'events';
import * as os from 'os';
import * as process from 'process';
import { DatabaseCacheManager } from './DatabaseCacheManager';
import { DatabaseQueryOptimizer } from './DatabaseQueryOptimizer';

/**
 * Performance Metrics
 */
export interface PerformanceMetrics {
  timestamp: string;
  
  // System metrics
  cpuUsage: number;
  memoryUsage: {
    total: number;
    used: number;
    free: number;
    percentage: number;
  };
  
  // Process metrics
  processMemory: {
    rss: number; // Resident Set Size
    heapTotal: number;
    heapUsed: number;
    external: number;
    arrayBuffers: number;
  };
  
  // Application metrics
  responseTime: number;
  throughput: number; // requests per second
  errorRate: number; // percentage
  activeConnections: number;
  
  // Database metrics
  databaseMetrics: {
    queryCount: number;
    avgQueryTime: number;
    slowQueries: number;
    cacheHitRate: number;
    connectionPoolSize: number;
  };
  
  // Voice processing metrics
  voiceMetrics: {
    recognitionLatency: number;
    processingLatency: number;
    successRate: number;
    activeListeners: number;
  };
}

/**
 * Performance Alert
 */
export interface PerformanceAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  type: 'memory' | 'cpu' | 'database' | 'response_time' | 'error_rate';
  message: string;
  value: number;
  threshold: number;
  timestamp: string;
  resolved: boolean;
}

/**
 * Performance Configuration
 */
export interface PerformanceConfig {
  monitoringInterval: number; // milliseconds
  retentionPeriod: number; // milliseconds
  alertThresholds: {
    cpuUsage: number; // percentage
    memoryUsage: number; // percentage
    responseTime: number; // milliseconds
    errorRate: number; // percentage
    slowQueryTime: number; // milliseconds
  };
  enableAlerting: boolean;
  enableMetricsCollection: boolean;
  maxMetricsHistory: number;
}

/**
 * Performance Monitor
 * Tracks application performance metrics and generates alerts
 */
export class PerformanceMonitor extends EventEmitter {
  private config: PerformanceConfig;
  private metricsHistory: PerformanceMetrics[] = [];
  private alerts: PerformanceAlert[] = [];
  private monitoringInterval?: NodeJS.Timeout;
  private startTime: number = Date.now();
  
  // Tracking variables
  private requestCount = 0;
  private errorCount = 0;
  private responseTimes: number[] = [];
  private voiceProcessingTimes: number[] = [];
  private voiceSuccessCount = 0;
  private voiceFailureCount = 0;

  constructor(
    private cacheManager?: DatabaseCacheManager,
    private queryOptimizer?: DatabaseQueryOptimizer,
    config?: Partial<PerformanceConfig>
  ) {
    super();
    
    this.config = {
      monitoringInterval: 10000, // 10 seconds
      retentionPeriod: 24 * 60 * 60 * 1000, // 24 hours
      alertThresholds: {
        cpuUsage: 80, // 80%
        memoryUsage: 85, // 85%
        responseTime: 2000, // 2 seconds
        errorRate: 5, // 5%
        slowQueryTime: 1000 // 1 second
      },
      enableAlerting: true,
      enableMetricsCollection: true,
      maxMetricsHistory: 8640, // 24 hours at 10-second intervals
      ...config
    };
  }

  /**
   * Start performance monitoring
   */
  start(): void {
    if (this.monitoringInterval) {
      return; // Already started
    }

    this.monitoringInterval = setInterval(() => {
      this.collectMetrics();
    }, this.config.monitoringInterval);

    // Start garbage collection monitoring
    this.setupGCMonitoring();

    this.emit('monitoring_started');
  }

  /**
   * Stop performance monitoring
   */
  stop(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = undefined;
    }

    this.emit('monitoring_stopped');
  }

  /**
   * Record a request for throughput calculation
   */
  recordRequest(responseTime: number, success: boolean = true): void {
    this.requestCount++;
    this.responseTimes.push(responseTime);
    
    if (!success) {
      this.errorCount++;
    }

    // Keep only recent response times for calculation
    if (this.responseTimes.length > 1000) {
      this.responseTimes = this.responseTimes.slice(-500);
    }
  }

  /**
   * Record voice processing metrics
   */
  recordVoiceProcessing(
    recognitionTime: number,
    processingTime: number,
    success: boolean
  ): void {
    this.voiceProcessingTimes.push(recognitionTime + processingTime);
    
    if (success) {
      this.voiceSuccessCount++;
    } else {
      this.voiceFailureCount++;
    }

    // Keep only recent processing times
    if (this.voiceProcessingTimes.length > 100) {
      this.voiceProcessingTimes = this.voiceProcessingTimes.slice(-50);
    }
  }

  /**
   * Get current performance metrics
   */
  getCurrentMetrics(): PerformanceMetrics {
    return this.collectMetrics();
  }

  /**
   * Get metrics history
   */
  getMetricsHistory(
    fromTime?: string,
    toTime?: string
  ): PerformanceMetrics[] {
    let history = this.metricsHistory;

    if (fromTime) {
      const fromTimestamp = new Date(fromTime).getTime();
      history = history.filter(m => new Date(m.timestamp).getTime() >= fromTimestamp);
    }

    if (toTime) {
      const toTimestamp = new Date(toTime).getTime();
      history = history.filter(m => new Date(m.timestamp).getTime() <= toTimestamp);
    }

    return history;
  }

  /**
   * Get performance summary
   */
  getPerformanceSummary(period: 'hour' | 'day' | 'week' = 'hour'): {
    averageMetrics: Partial<PerformanceMetrics>;
    peakMetrics: Partial<PerformanceMetrics>;
    trendsAnalysis: {
      cpuTrend: 'increasing' | 'decreasing' | 'stable';
      memoryTrend: 'increasing' | 'decreasing' | 'stable';
      responseTimeTrend: 'increasing' | 'decreasing' | 'stable';
    };
    recommendations: string[];
  } {
    const periodMs = this.getPeriodMilliseconds(period);
    const cutoffTime = Date.now() - periodMs;
    
    const recentMetrics = this.metricsHistory.filter(
      m => new Date(m.timestamp).getTime() > cutoffTime
    );

    if (recentMetrics.length === 0) {
      return {
        averageMetrics: {},
        peakMetrics: {},
        trendsAnalysis: {
          cpuTrend: 'stable',
          memoryTrend: 'stable',
          responseTimeTrend: 'stable'
        },
        recommendations: []
      };
    }

    const averageMetrics = this.calculateAverageMetrics(recentMetrics);
    const peakMetrics = this.calculatePeakMetrics(recentMetrics);
    const trendsAnalysis = this.analyzeTrends(recentMetrics);
    const recommendations = this.generateRecommendations(averageMetrics, trendsAnalysis);

    return {
      averageMetrics,
      peakMetrics,
      trendsAnalysis,
      recommendations
    };
  }

  /**
   * Get active alerts
   */
  getActiveAlerts(): PerformanceAlert[] {
    return this.alerts.filter(alert => !alert.resolved);
  }

  /**
   * Get all alerts
   */
  getAllAlerts(): PerformanceAlert[] {
    return [...this.alerts];
  }

  /**
   * Resolve an alert
   */
  resolveAlert(alertId: string): void {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.resolved = true;
      this.emit('alert_resolved', alert);
    }
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<PerformanceConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Restart monitoring if interval changed
    if (newConfig.monitoringInterval && this.monitoringInterval) {
      this.stop();
      this.start();
    }

    this.emit('config_updated', this.config);
  }

  /**
   * Get resource utilization forecast
   */
  getResourceForecast(hours: number = 24): {
    cpu: Array<{ timestamp: string; predicted: number; confidence: number }>;
    memory: Array<{ timestamp: string; predicted: number; confidence: number }>;
  } {
    // Simple linear regression forecast
    const recentMetrics = this.metricsHistory.slice(-100); // Last 100 data points
    
    if (recentMetrics.length < 10) {
      return { cpu: [], memory: [] };
    }

    const cpuForecast = this.forecastMetric(
      recentMetrics.map(m => m.cpuUsage),
      hours
    );
    
    const memoryForecast = this.forecastMetric(
      recentMetrics.map(m => m.memoryUsage.percentage),
      hours
    );

    return {
      cpu: cpuForecast,
      memory: memoryForecast
    };
  }

  // Private methods

  private collectMetrics(): PerformanceMetrics {
    const timestamp = new Date().toISOString();
    
    // System metrics
    const cpuUsage = this.getCPUUsage();
    const memoryUsage = this.getMemoryUsage();
    
    // Process metrics
    const processMemory = process.memoryUsage();
    
    // Application metrics
    const responseTime = this.getAverageResponseTime();
    const throughput = this.getThroughput();
    const errorRate = this.getErrorRate();
    
    // Database metrics
    const databaseMetrics = this.getDatabaseMetrics();
    
    // Voice processing metrics
    const voiceMetrics = this.getVoiceMetrics();

    const metrics: PerformanceMetrics = {
      timestamp,
      cpuUsage,
      memoryUsage,
      processMemory,
      responseTime,
      throughput,
      errorRate,
      activeConnections: 1, // Placeholder
      databaseMetrics,
      voiceMetrics
    };

    if (this.config.enableMetricsCollection) {
      this.storeMetrics(metrics);
    }

    if (this.config.enableAlerting) {
      this.checkAlerts(metrics);
    }

    this.emit('metrics_collected', metrics);
    return metrics;
  }

  private getCPUUsage(): number {
    // Get CPU usage (approximation)
    const cpus = os.cpus();
    let totalIdle = 0;
    let totalTick = 0;
    
    cpus.forEach(cpu => {
      for (const type in cpu.times) {
        totalTick += cpu.times[type as keyof typeof cpu.times];
      }
      totalIdle += cpu.times.idle;
    });
    
    return 100 - ~~(100 * totalIdle / totalTick);
  }

  private getMemoryUsage(): PerformanceMetrics['memoryUsage'] {
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;
    
    return {
      total: totalMemory,
      used: usedMemory,
      free: freeMemory,
      percentage: (usedMemory / totalMemory) * 100
    };
  }

  private getAverageResponseTime(): number {
    if (this.responseTimes.length === 0) return 0;
    
    return this.responseTimes.reduce((sum, time) => sum + time, 0) / this.responseTimes.length;
  }

  private getThroughput(): number {
    // Calculate requests per second over the monitoring interval
    const intervalSeconds = this.config.monitoringInterval / 1000;
    return this.requestCount / intervalSeconds;
  }

  private getErrorRate(): number {
    if (this.requestCount === 0) return 0;
    return (this.errorCount / this.requestCount) * 100;
  }

  private getDatabaseMetrics(): PerformanceMetrics['databaseMetrics'] {
    if (!this.cacheManager || !this.queryOptimizer) {
      return {
        queryCount: 0,
        avgQueryTime: 0,
        slowQueries: 0,
        cacheHitRate: 0,
        connectionPoolSize: 1
      };
    }

    const cacheStats = this.cacheManager.getStats();
    const performanceReport = this.queryOptimizer.getPerformanceReport();
    
    return {
      queryCount: performanceReport.totalQueries,
      avgQueryTime: performanceReport.avgExecutionTime,
      slowQueries: performanceReport.slowQueries.length,
      cacheHitRate: cacheStats.hitRate * 100,
      connectionPoolSize: 1 // SQLite is single connection
    };
  }

  private getVoiceMetrics(): PerformanceMetrics['voiceMetrics'] {
    const totalVoiceRequests = this.voiceSuccessCount + this.voiceFailureCount;
    const avgProcessingTime = this.voiceProcessingTimes.length > 0
      ? this.voiceProcessingTimes.reduce((sum, time) => sum + time, 0) / this.voiceProcessingTimes.length
      : 0;

    return {
      recognitionLatency: avgProcessingTime * 0.3, // Estimate
      processingLatency: avgProcessingTime * 0.7, // Estimate
      successRate: totalVoiceRequests > 0 ? (this.voiceSuccessCount / totalVoiceRequests) * 100 : 100,
      activeListeners: 1 // Placeholder
    };
  }

  private storeMetrics(metrics: PerformanceMetrics): void {
    this.metricsHistory.push(metrics);
    
    // Maintain history size limit
    if (this.metricsHistory.length > this.config.maxMetricsHistory) {
      this.metricsHistory = this.metricsHistory.slice(-this.config.maxMetricsHistory);
    }
    
    // Clean up old metrics based on retention period
    const cutoffTime = Date.now() - this.config.retentionPeriod;
    this.metricsHistory = this.metricsHistory.filter(
      m => new Date(m.timestamp).getTime() > cutoffTime
    );
  }

  private checkAlerts(metrics: PerformanceMetrics): void {
    const alerts: PerformanceAlert[] = [];
    
    // CPU usage alert
    if (metrics.cpuUsage > this.config.alertThresholds.cpuUsage) {
      alerts.push(this.createAlert(
        'cpu',
        'critical',
        `High CPU usage: ${metrics.cpuUsage.toFixed(1)}%`,
        metrics.cpuUsage,
        this.config.alertThresholds.cpuUsage
      ));
    }
    
    // Memory usage alert
    if (metrics.memoryUsage.percentage > this.config.alertThresholds.memoryUsage) {
      alerts.push(this.createAlert(
        'memory',
        'critical',
        `High memory usage: ${metrics.memoryUsage.percentage.toFixed(1)}%`,
        metrics.memoryUsage.percentage,
        this.config.alertThresholds.memoryUsage
      ));
    }
    
    // Response time alert
    if (metrics.responseTime > this.config.alertThresholds.responseTime) {
      alerts.push(this.createAlert(
        'response_time',
        'warning',
        `Slow response time: ${metrics.responseTime.toFixed(0)}ms`,
        metrics.responseTime,
        this.config.alertThresholds.responseTime
      ));
    }
    
    // Error rate alert
    if (metrics.errorRate > this.config.alertThresholds.errorRate) {
      alerts.push(this.createAlert(
        'error_rate',
        'warning',
        `High error rate: ${metrics.errorRate.toFixed(1)}%`,
        metrics.errorRate,
        this.config.alertThresholds.errorRate
      ));
    }
    
    // Database slow queries alert
    if (metrics.databaseMetrics.avgQueryTime > this.config.alertThresholds.slowQueryTime) {
      alerts.push(this.createAlert(
        'database',
        'warning',
        `Slow database queries: ${metrics.databaseMetrics.avgQueryTime.toFixed(0)}ms average`,
        metrics.databaseMetrics.avgQueryTime,
        this.config.alertThresholds.slowQueryTime
      ));
    }

    // Emit new alerts
    alerts.forEach(alert => {
      this.alerts.push(alert);
      this.emit('alert_created', alert);
    });
  }

  private createAlert(
    type: PerformanceAlert['type'],
    severity: PerformanceAlert['severity'],
    message: string,
    value: number,
    threshold: number
  ): PerformanceAlert {
    return {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      severity,
      type,
      message,
      value,
      threshold,
      timestamp: new Date().toISOString(),
      resolved: false
    };
  }

  private setupGCMonitoring(): void {
    // Monitor garbage collection if available
    if (process.env.NODE_ENV === 'development') {
      // Add GC monitoring in development
      process.on('exit', () => {
        const memoryUsage = process.memoryUsage();
        console.log('Final memory usage:', memoryUsage);
      });
    }
  }

  private getPeriodMilliseconds(period: 'hour' | 'day' | 'week'): number {
    switch (period) {
      case 'hour': return 60 * 60 * 1000;
      case 'day': return 24 * 60 * 60 * 1000;
      case 'week': return 7 * 24 * 60 * 60 * 1000;
      default: return 60 * 60 * 1000;
    }
  }

  private calculateAverageMetrics(metrics: PerformanceMetrics[]): Partial<PerformanceMetrics> {
    if (metrics.length === 0) return {};

    const sum = metrics.reduce((acc, m) => ({
      cpuUsage: (acc.cpuUsage || 0) + m.cpuUsage,
      memoryUsage: (acc.memoryUsage || 0) + m.memoryUsage.percentage,
      responseTime: (acc.responseTime || 0) + m.responseTime,
      errorRate: (acc.errorRate || 0) + m.errorRate
    }), {} as any);

    const count = metrics.length;
    return {
      cpuUsage: sum.cpuUsage / count,
      memoryUsage: { percentage: sum.memoryUsage / count } as any,
      responseTime: sum.responseTime / count,
      errorRate: sum.errorRate / count
    };
  }

  private calculatePeakMetrics(metrics: PerformanceMetrics[]): Partial<PerformanceMetrics> {
    if (metrics.length === 0) return {};

    return {
      cpuUsage: Math.max(...metrics.map(m => m.cpuUsage)),
      memoryUsage: { 
        percentage: Math.max(...metrics.map(m => m.memoryUsage.percentage)) 
      } as any,
      responseTime: Math.max(...metrics.map(m => m.responseTime)),
      errorRate: Math.max(...metrics.map(m => m.errorRate))
    };
  }

  private analyzeTrends(metrics: PerformanceMetrics[]): {
    cpuTrend: 'increasing' | 'decreasing' | 'stable';
    memoryTrend: 'increasing' | 'decreasing' | 'stable';
    responseTimeTrend: 'increasing' | 'decreasing' | 'stable';
  } {
    if (metrics.length < 2) {
      return {
        cpuTrend: 'stable',
        memoryTrend: 'stable',
        responseTimeTrend: 'stable'
      };
    }

    const cpuTrend = this.calculateTrend(metrics.map(m => m.cpuUsage));
    const memoryTrend = this.calculateTrend(metrics.map(m => m.memoryUsage.percentage));
    const responseTimeTrend = this.calculateTrend(metrics.map(m => m.responseTime));

    return {
      cpuTrend,
      memoryTrend,
      responseTimeTrend
    };
  }

  private calculateTrend(values: number[]): 'increasing' | 'decreasing' | 'stable' {
    if (values.length < 2) return 'stable';
    
    const first = values.slice(0, Math.floor(values.length / 2));
    const second = values.slice(Math.floor(values.length / 2));
    
    const firstAvg = first.reduce((sum, v) => sum + v, 0) / first.length;
    const secondAvg = second.reduce((sum, v) => sum + v, 0) / second.length;
    
    const change = (secondAvg - firstAvg) / firstAvg;
    
    if (change > 0.1) return 'increasing';
    if (change < -0.1) return 'decreasing';
    return 'stable';
  }

  private generateRecommendations(
    averageMetrics: Partial<PerformanceMetrics>,
    trends: any
  ): string[] {
    const recommendations: string[] = [];

    if (averageMetrics.cpuUsage && averageMetrics.cpuUsage > 60) {
      recommendations.push('Consider optimizing CPU-intensive operations or scaling resources');
    }

    if (averageMetrics.memoryUsage?.percentage && averageMetrics.memoryUsage.percentage > 70) {
      recommendations.push('Monitor memory usage and consider implementing memory optimization');
    }

    if (averageMetrics.responseTime && averageMetrics.responseTime > 1000) {
      recommendations.push('Optimize response times through caching or query optimization');
    }

    if (trends.cpuTrend === 'increasing') {
      recommendations.push('CPU usage is trending upward - investigate potential performance issues');
    }

    if (trends.memoryTrend === 'increasing') {
      recommendations.push('Memory usage is increasing - check for memory leaks');
    }

    return recommendations;
  }

  private forecastMetric(
    values: number[],
    hours: number
  ): Array<{ timestamp: string; predicted: number; confidence: number }> {
    if (values.length < 2) return [];

    // Simple linear regression
    const n = values.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const y = values;

    const sumX = x.reduce((sum, val) => sum + val, 0);
    const sumY = y.reduce((sum, val) => sum + val, 0);
    const sumXY = x.reduce((sum, val, i) => sum + val * y[i], 0);
    const sumXX = x.reduce((sum, val) => sum + val * val, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    // Generate predictions
    const predictions: Array<{ timestamp: string; predicted: number; confidence: number }> = [];
    const intervalMinutes = this.config.monitoringInterval / (60 * 1000);
    const pointsToPredict = (hours * 60) / intervalMinutes;

    for (let i = 1; i <= pointsToPredict; i++) {
      const futureX = n + i;
      const predicted = Math.max(0, slope * futureX + intercept);
      const timestamp = new Date(Date.now() + i * this.config.monitoringInterval).toISOString();
      
      // Simple confidence calculation (decreases with distance)
      const confidence = Math.max(0.1, 1 - (i / pointsToPredict) * 0.8);

      predictions.push({
        timestamp,
        predicted,
        confidence
      });
    }

    return predictions;
  }

  /**
   * Reset performance counters
   */
  resetCounters(): void {
    this.requestCount = 0;
    this.errorCount = 0;
    this.responseTimes = [];
    this.voiceProcessingTimes = [];
    this.voiceSuccessCount = 0;
    this.voiceFailureCount = 0;
  }
}