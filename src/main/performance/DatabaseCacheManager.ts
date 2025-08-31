import { EventEmitter } from 'events';
import { LRUCache } from 'lru-cache';
import { DatabaseConnection } from '../database/DatabaseConnection';

/**
 * Cache Configuration
 */
export interface CacheConfig {
  maxSize: number; // Maximum number of cache entries
  ttl: number; // Time to live in milliseconds
  refreshThreshold: number; // Refresh threshold (0-1)
  enableMemoryLimit: boolean;
  memoryLimitMB: number;
  enableStatsTracking: boolean;
}

/**
 * Cache Statistics
 */
export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  totalRequests: number;
  cacheSize: number;
  memoryUsageMB: number;
  topQueries: Array<{ query: string; count: number; avgTime: number }>;
  lastCleanup: string;
}

/**
 * Query Cache Entry
 */
interface CacheEntry {
  data: any;
  timestamp: number;
  ttl: number;
  accessCount: number;
  lastAccessed: number;
  queryHash: string;
  size: number;
}

/**
 * Database Cache Manager
 * Provides intelligent caching for database queries with TTL, LRU eviction, and statistics
 */
export class DatabaseCacheManager extends EventEmitter {
  private cache: LRUCache<string, CacheEntry>;
  private config: CacheConfig;
  private stats: CacheStats;
  private queryStats: Map<string, { count: number; totalTime: number; avgTime: number }>;
  private cleanupInterval?: NodeJS.Timeout;

  constructor(private db: DatabaseConnection, config?: Partial<CacheConfig>) {
    super();
    
    this.config = {
      maxSize: 1000,
      ttl: 5 * 60 * 1000, // 5 minutes default
      refreshThreshold: 0.8, // Refresh when 80% of TTL has passed
      enableMemoryLimit: true,
      memoryLimitMB: 50,
      enableStatsTracking: true,
      ...config
    };

    this.stats = {
      hits: 0,
      misses: 0,
      hitRate: 0,
      totalRequests: 0,
      cacheSize: 0,
      memoryUsageMB: 0,
      topQueries: [],
      lastCleanup: new Date().toISOString()
    };

    this.queryStats = new Map();
    this.initializeCache();
    this.startCleanupProcess();
  }

  /**
   * Initialize LRU cache with configuration
   */
  private initializeCache(): void {
    this.cache = new LRUCache({
      max: this.config.maxSize,
      dispose: (value: CacheEntry, key: string) => {
        this.emit('cache_eviction', { key, entry: value });
      },
      updateAgeOnGet: true,
      updateAgeOnHas: true
    });
  }

  /**
   * Get data from cache or database
   */
  async get<T = any>(
    cacheKey: string,
    queryFn: () => Promise<T>,
    options: {
      ttl?: number;
      forceRefresh?: boolean;
      enableRefresh?: boolean;
    } = {}
  ): Promise<T> {
    const startTime = Date.now();
    const { ttl = this.config.ttl, forceRefresh = false, enableRefresh = true } = options;

    try {
      // Check cache first (unless force refresh)
      if (!forceRefresh) {
        const cachedEntry = this.cache.get(cacheKey);
        if (cachedEntry && this.isCacheValid(cachedEntry)) {
          this.updateCacheStats(true, startTime);
          this.updateAccessInfo(cachedEntry);
          
          // Background refresh if near expiry
          if (enableRefresh && this.shouldRefreshCache(cachedEntry)) {
            this.refreshCacheInBackground(cacheKey, queryFn, ttl);
          }

          return cachedEntry.data as T;
        }
      }

      // Cache miss - fetch from database
      const data = await queryFn();
      const queryTime = Date.now() - startTime;

      // Store in cache
      const entry: CacheEntry = {
        data,
        timestamp: Date.now(),
        ttl,
        accessCount: 1,
        lastAccessed: Date.now(),
        queryHash: this.hashQuery(cacheKey),
        size: this.estimateDataSize(data)
      };

      this.cache.set(cacheKey, entry);
      this.updateCacheStats(false, startTime);
      this.updateQueryStats(cacheKey, queryTime);

      return data;

    } catch (error) {
      console.error('Cache get error:', error);
      throw error;
    }
  }

  /**
   * Specialized method for project queries
   */
  async getProjects(
    filters: {
      type?: string;
      status?: string;
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<any[]> {
    const cacheKey = `projects:${JSON.stringify(filters)}`;
    
    return this.get(cacheKey, async () => {
      let query = 'SELECT * FROM projects WHERE 1=1';
      const params: any[] = [];

      if (filters.type) {
        query += ' AND type = ?';
        params.push(filters.type);
      }

      if (filters.status) {
        query += ' AND status = ?';
        params.push(filters.status);
      }

      query += ' ORDER BY last_modified DESC';

      if (filters.limit) {
        query += ' LIMIT ?';
        params.push(filters.limit);
        
        if (filters.offset) {
          query += ' OFFSET ?';
          params.push(filters.offset);
        }
      }

      return await this.db.all(query, params);
    }, { ttl: 2 * 60 * 1000 }); // 2 minutes for project data
  }

  /**
   * Specialized method for file queries
   */
  async getProjectFiles(
    projectId: string,
    options: {
      type?: string;
      language?: string;
      limit?: number;
    } = {}
  ): Promise<any[]> {
    const cacheKey = `files:${projectId}:${JSON.stringify(options)}`;
    
    return this.get(cacheKey, async () => {
      let query = 'SELECT * FROM files WHERE project_id = ?';
      const params: any[] = [projectId];

      if (options.type) {
        query += ' AND type = ?';
        params.push(options.type);
      }

      if (options.language) {
        query += ' AND language = ?';
        params.push(options.language);
      }

      query += ' ORDER BY relative_path';

      if (options.limit) {
        query += ' LIMIT ?';
        params.push(options.limit);
      }

      return await this.db.all(query, params);
    }, { ttl: 5 * 60 * 1000 }); // 5 minutes for file data
  }

  /**
   * Specialized method for dependency queries
   */
  async getProjectDependencies(
    projectId: string,
    includeOutdated: boolean = false
  ): Promise<any[]> {
    const cacheKey = `dependencies:${projectId}:outdated-${includeOutdated}`;
    
    return this.get(cacheKey, async () => {
      let query = `
        SELECT d.*, 
               CASE WHEN d.is_outdated = 1 THEN d.latest_version ELSE NULL END as available_update
        FROM dependencies d 
        WHERE d.project_id = ?
      `;
      
      if (!includeOutdated) {
        query += ' AND d.is_outdated = 0';
      }

      query += ' ORDER BY d.type, d.name';

      return await this.db.all(query, [projectId]);
    }, { ttl: 10 * 60 * 1000 }); // 10 minutes for dependency data
  }

  /**
   * Specialized method for search queries
   */
  async searchProjects(
    searchTerm: string,
    filters: {
      type?: string;
      technologies?: string[];
      limit?: number;
    } = {}
  ): Promise<any[]> {
    const cacheKey = `search:${searchTerm}:${JSON.stringify(filters)}`;
    
    return this.get(cacheKey, async () => {
      const limit = filters.limit || 50;
      let query = `
        SELECT p.*, 
               snippet(search_fts) as search_snippet,
               rank as search_rank
        FROM search_fts 
        JOIN projects p ON search_fts.entity_id = p.id
        WHERE search_fts MATCH ? AND entity_type = 'project'
      `;
      const params: any[] = [searchTerm];

      if (filters.type) {
        query += ' AND p.type = ?';
        params.push(filters.type);
      }

      if (filters.technologies && filters.technologies.length > 0) {
        const techPlaceholders = filters.technologies.map(() => '?').join(',');
        query += ` AND p.id IN (
          SELECT pt.project_id FROM project_technologies pt 
          WHERE pt.name IN (${techPlaceholders})
        )`;
        params.push(...filters.technologies);
      }

      query += ' ORDER BY search_rank DESC LIMIT ?';
      params.push(limit);

      return await this.db.all(query, params);
    }, { ttl: 30 * 1000 }); // 30 seconds for search results
  }

  /**
   * Get aggregated project statistics
   */
  async getProjectStatistics(): Promise<{
    totalProjects: number;
    projectsByType: Array<{ type: string; count: number }>;
    totalFiles: number;
    totalSize: number;
    recentActivity: Array<{ date: string; count: number }>;
  }> {
    const cacheKey = 'statistics:projects';
    
    return this.get(cacheKey, async () => {
      const [totalProjects, projectsByType, totalFiles, totalSize, recentActivity] = await Promise.all([
        this.db.get('SELECT COUNT(*) as count FROM projects WHERE status = ?', ['active']),
        this.db.all(`
          SELECT type, COUNT(*) as count 
          FROM projects 
          WHERE status = 'active' 
          GROUP BY type 
          ORDER BY count DESC
        `),
        this.db.get('SELECT COUNT(*) as count FROM files'),
        this.db.get('SELECT SUM(total_size) as total FROM projects WHERE status = ?', ['active']),
        this.db.all(`
          SELECT 
            DATE(last_modified) as date,
            COUNT(*) as count
          FROM projects 
          WHERE last_modified >= date('now', '-30 days')
          GROUP BY DATE(last_modified)
          ORDER BY date DESC
          LIMIT 30
        `)
      ]);

      return {
        totalProjects: totalProjects?.count || 0,
        projectsByType: projectsByType || [],
        totalFiles: totalFiles?.count || 0,
        totalSize: totalSize?.total || 0,
        recentActivity: recentActivity || []
      };
    }, { ttl: 60 * 1000 }); // 1 minute for statistics
  }

  /**
   * Invalidate cache entries by pattern
   */
  invalidate(pattern: string | RegExp): void {
    const keysToDelete: string[] = [];
    
    for (const [key] of this.cache.entries()) {
      if (typeof pattern === 'string') {
        if (key.includes(pattern)) {
          keysToDelete.push(key);
        }
      } else {
        if (pattern.test(key)) {
          keysToDelete.push(key);
        }
      }
    }

    keysToDelete.forEach(key => {
      this.cache.delete(key);
    });

    this.emit('cache_invalidated', { pattern, keysDeleted: keysToDelete.length });
  }

  /**
   * Invalidate project-related caches
   */
  invalidateProject(projectId: string): void {
    this.invalidate(`project:${projectId}`);
    this.invalidate(`files:${projectId}`);
    this.invalidate(`dependencies:${projectId}`);
    this.invalidate('statistics:');
    this.invalidate('search:');
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    const size = this.cache.size;
    this.cache.clear();
    this.stats.cacheSize = 0;
    this.emit('cache_cleared', { entriesCleared: size });
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    this.updateStatsCalculations();
    return { ...this.stats };
  }

  /**
   * Get detailed cache information
   */
  getCacheInfo(): {
    config: CacheConfig;
    stats: CacheStats;
    entries: Array<{
      key: string;
      size: number;
      age: number;
      accessCount: number;
      lastAccessed: string;
    }>;
  } {
    const entries: Array<{
      key: string;
      size: number;
      age: number;
      accessCount: number;
      lastAccessed: string;
    }> = [];

    for (const [key, entry] of this.cache.entries()) {
      entries.push({
        key,
        size: entry.size,
        age: Date.now() - entry.timestamp,
        accessCount: entry.accessCount,
        lastAccessed: new Date(entry.lastAccessed).toISOString()
      });
    }

    return {
      config: this.config,
      stats: this.getStats(),
      entries: entries.sort((a, b) => b.accessCount - a.accessCount)
    };
  }

  /**
   * Update cache configuration
   */
  updateConfig(newConfig: Partial<CacheConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    // Reinitialize cache if max size changed
    if (newConfig.maxSize && newConfig.maxSize !== this.cache.max) {
      this.initializeCache();
    }

    this.emit('config_updated', this.config);
  }

  // Private helper methods

  private isCacheValid(entry: CacheEntry): boolean {
    return (Date.now() - entry.timestamp) < entry.ttl;
  }

  private shouldRefreshCache(entry: CacheEntry): boolean {
    const age = Date.now() - entry.timestamp;
    return age > (entry.ttl * this.config.refreshThreshold);
  }

  private async refreshCacheInBackground(
    cacheKey: string,
    queryFn: () => Promise<any>,
    ttl: number
  ): Promise<void> {
    try {
      const data = await queryFn();
      const entry: CacheEntry = {
        data,
        timestamp: Date.now(),
        ttl,
        accessCount: 1,
        lastAccessed: Date.now(),
        queryHash: this.hashQuery(cacheKey),
        size: this.estimateDataSize(data)
      };
      
      this.cache.set(cacheKey, entry);
      this.emit('cache_refreshed', { key: cacheKey });
    } catch (error) {
      console.error('Background cache refresh error:', error);
    }
  }

  private updateCacheStats(hit: boolean, startTime: number): void {
    if (!this.config.enableStatsTracking) return;

    const responseTime = Date.now() - startTime;
    
    if (hit) {
      this.stats.hits++;
    } else {
      this.stats.misses++;
    }

    this.stats.totalRequests++;
    this.stats.hitRate = this.stats.hits / this.stats.totalRequests;
  }

  private updateAccessInfo(entry: CacheEntry): void {
    entry.accessCount++;
    entry.lastAccessed = Date.now();
  }

  private updateQueryStats(cacheKey: string, queryTime: number): void {
    if (!this.config.enableStatsTracking) return;

    const existing = this.queryStats.get(cacheKey);
    if (existing) {
      existing.count++;
      existing.totalTime += queryTime;
      existing.avgTime = existing.totalTime / existing.count;
    } else {
      this.queryStats.set(cacheKey, {
        count: 1,
        totalTime: queryTime,
        avgTime: queryTime
      });
    }
  }

  private updateStatsCalculations(): void {
    this.stats.cacheSize = this.cache.size;
    this.stats.memoryUsageMB = this.calculateMemoryUsage();
    this.stats.topQueries = this.getTopQueries();
  }

  private calculateMemoryUsage(): number {
    let totalSize = 0;
    for (const [, entry] of this.cache.entries()) {
      totalSize += entry.size;
    }
    return totalSize / (1024 * 1024); // Convert to MB
  }

  private getTopQueries(): Array<{ query: string; count: number; avgTime: number }> {
    return Array.from(this.queryStats.entries())
      .map(([query, stats]) => ({
        query: query.length > 50 ? query.substring(0, 47) + '...' : query,
        count: stats.count,
        avgTime: Math.round(stats.avgTime)
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }

  private hashQuery(query: string): string {
    // Simple hash function for query identification
    let hash = 0;
    for (let i = 0; i < query.length; i++) {
      const char = query.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString();
  }

  private estimateDataSize(data: any): number {
    // Rough estimation of data size in bytes
    try {
      return JSON.stringify(data).length * 2; // Unicode characters are ~2 bytes
    } catch {
      return 1024; // Default fallback
    }
  }

  private startCleanupProcess(): void {
    // Run cleanup every 10 minutes
    this.cleanupInterval = setInterval(() => {
      this.performCleanup();
    }, 10 * 60 * 1000);
  }

  private performCleanup(): void {
    const sizeBefore = this.cache.size;
    const memoryBefore = this.calculateMemoryUsage();

    // Remove expired entries
    const now = Date.now();
    const expiredKeys: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      if (!this.isCacheValid(entry)) {
        expiredKeys.push(key);
      }
    }

    expiredKeys.forEach(key => this.cache.delete(key));

    // Check memory limit
    if (this.config.enableMemoryLimit) {
      const currentMemory = this.calculateMemoryUsage();
      if (currentMemory > this.config.memoryLimitMB) {
        // Remove least recently used entries until under limit
        const entriesToRemove = Math.ceil(this.cache.size * 0.2); // Remove 20%
        const sortedEntries = Array.from(this.cache.entries())
          .sort(([, a], [, b]) => a.lastAccessed - b.lastAccessed);

        for (let i = 0; i < entriesToRemove && i < sortedEntries.length; i++) {
          this.cache.delete(sortedEntries[i][0]);
        }
      }
    }

    const sizeAfter = this.cache.size;
    const memoryAfter = this.calculateMemoryUsage();

    this.stats.lastCleanup = new Date().toISOString();

    this.emit('cache_cleanup', {
      entriesRemoved: sizeBefore - sizeAfter,
      memoryFreed: memoryBefore - memoryAfter,
      expiredEntries: expiredKeys.length
    });
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.clear();
  }
}
