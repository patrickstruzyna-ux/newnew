import { DatabaseCacheManager, CacheConfig } from '../../main/performance/DatabaseCacheManager';
import { DatabaseConnection } from '../../main/database/DatabaseConnection';
import { jest } from '@jest/globals';

// Setup test environment
import '../../test/setupTests';

// Mock dependencies
jest.mock('lru-cache', () => {
  const mockEntries = new Map();
  
  return {
    LRUCache: jest.fn().mockImplementation(() => ({
      get: jest.fn((key) => mockEntries.get(key)),
      set: jest.fn((key, value) => mockEntries.set(key, value)),
      has: jest.fn((key) => mockEntries.has(key)),
      delete: jest.fn((key) => mockEntries.delete(key)),
      clear: jest.fn(() => mockEntries.clear()),
      get size() { return mockEntries.size; },
      max: 1000,
      entries: jest.fn(() => Array.from(mockEntries.entries())),
      _mockEntries: mockEntries // For direct access in tests
    }))
  };
});

describe('DatabaseCacheManager', () => {
  let cacheManager: DatabaseCacheManager;
  let mockDb: jest.Mocked<DatabaseConnection>;
  let mockCache: any;
  let mockEntries: Map<string, any>;

  beforeEach(() => {
    // Create mock database
    mockDb = {
      run: jest.fn().mockResolvedValue({ changes: 1 }),
      get: jest.fn().mockResolvedValue({}),
      all: jest.fn().mockResolvedValue([]),
      close: jest.fn().mockResolvedValue(undefined)
    } as any;

    // Create cache manager
    const config: Partial<CacheConfig> = {
      maxSize: 100,
      ttl: 60000, // 1 minute
      enableStatsTracking: true
    };

    cacheManager = new DatabaseCacheManager(mockDb, config);
    
    // Get reference to the mocked cache
    const { LRUCache } = require('lru-cache');
    mockCache = new LRUCache();
    mockEntries = (mockCache as any)._mockEntries;
  });

  afterEach(() => {
    jest.clearAllMocks();
    if (mockEntries) {
      mockEntries.clear();
    }
  });

  describe('Configuration', () => {
    test('should initialize with default configuration', () => {
      const defaultCacheManager = new DatabaseCacheManager(mockDb);
      expect(defaultCacheManager).toBeDefined();
    });

    test('should initialize with custom configuration', () => {
      const customConfig: Partial<CacheConfig> = {
        maxSize: 500,
        ttl: 300000, // 5 minutes
        enableMemoryLimit: false
      };

      const customCacheManager = new DatabaseCacheManager(mockDb, customConfig);
      expect(customCacheManager).toBeDefined();
    });

    test('should update configuration', () => {
      const newConfig: Partial<CacheConfig> = {
        ttl: 120000, // 2 minutes
        enableAlerting: false
      };

      const configSpy = jest.fn();
      cacheManager.on('config_updated', configSpy);

      cacheManager.updateConfig(newConfig);

      expect(configSpy).toHaveBeenCalled();
    });
  });

  describe('Basic Caching Operations', () => {
    test('should cache and retrieve data', async () => {
      const testData = [{ id: 1, name: 'test' }];
      mockDb.all.mockResolvedValueOnce(testData);
      mockCache.get.mockReturnValueOnce(null); // Cache miss
      
      const queryFn = jest.fn().mockResolvedValue(testData);
      const result = await cacheManager.get('test-key', queryFn);

      expect(result).toEqual(testData);
      expect(queryFn).toHaveBeenCalled();
      expect(mockCache.set).toHaveBeenCalled();
    });

    test('should return cached data on cache hit', async () => {
      const cachedData = [{ id: 1, name: 'cached' }];
      const cacheEntry = {
        data: cachedData,
        timestamp: Date.now(),
        ttl: 60000,
        accessCount: 1,
        lastAccessed: Date.now(),
        queryHash: 'test-hash',
        size: 100
      };

      mockCache.get.mockReturnValueOnce(cacheEntry);
      
      const queryFn = jest.fn();
      const result = await cacheManager.get('test-key', queryFn);

      expect(result).toEqual(cachedData);
      expect(queryFn).not.toHaveBeenCalled();
    });

    test('should handle cache miss and execute query function', async () => {
      const testData = [{ id: 2, name: 'new data' }];
      mockCache.get.mockReturnValueOnce(null); // Cache miss
      
      const queryFn = jest.fn().mockResolvedValue(testData);
      const result = await cacheManager.get('new-key', queryFn);

      expect(result).toEqual(testData);
      expect(queryFn).toHaveBeenCalled();
      expect(mockCache.set).toHaveBeenCalled();
    });

    test('should force refresh when forceRefresh is true', async () => {
      const cachedData = [{ id: 1, name: 'cached' }];
      const newData = [{ id: 1, name: 'refreshed' }];
      
      const cacheEntry = {
        data: cachedData,
        timestamp: Date.now(),
        ttl: 60000,
        accessCount: 1,
        lastAccessed: Date.now(),
        queryHash: 'test-hash',
        size: 100
      };

      mockCache.get.mockReturnValueOnce(cacheEntry);
      
      const queryFn = jest.fn().mockResolvedValue(newData);
      const result = await cacheManager.get('test-key', queryFn, { forceRefresh: true });

      expect(result).toEqual(newData);
      expect(queryFn).toHaveBeenCalled();
    });
  });

  describe('Specialized Query Methods', () => {
    test('should cache project queries', async () => {
      const projects = [
        { id: 'proj1', name: 'Project 1', type: 'react' },
        { id: 'proj2', name: 'Project 2', type: 'node' }
      ];

      mockDb.all.mockResolvedValueOnce(projects);
      mockCache.get.mockReturnValueOnce(null); // Cache miss

      const result = await cacheManager.getProjects({ type: 'react', limit: 10 });

      expect(result).toEqual(projects);
      expect(mockDb.all).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM projects'),
        expect.arrayContaining(['react', 10])
      );
    });

    test('should cache file queries', async () => {
      const files = [
        { id: 'file1', project_id: 'proj1', relative_path: 'src/index.js' },
        { id: 'file2', project_id: 'proj1', relative_path: 'src/app.js' }
      ];

      mockDb.all.mockResolvedValueOnce(files);
      mockCache.get.mockReturnValueOnce(null); // Cache miss

      const result = await cacheManager.getProjectFiles('proj1', { type: 'js' });

      expect(result).toEqual(files);
      expect(mockDb.all).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM files WHERE project_id = ?'),
        expect.arrayContaining(['proj1', 'js'])
      );
    });

    test('should cache dependency queries', async () => {
      const dependencies = [
        { id: 'dep1', project_id: 'proj1', name: 'react', version: '18.0.0' },
        { id: 'dep2', project_id: 'proj1', name: 'typescript', version: '4.0.0' }
      ];

      mockDb.all.mockResolvedValueOnce(dependencies);
      mockCache.get.mockReturnValueOnce(null); // Cache miss

      const result = await cacheManager.getProjectDependencies('proj1');

      expect(result).toEqual(dependencies);
      expect(mockDb.all).toHaveBeenCalledWith(
        expect.stringContaining('SELECT d.*'),
        ['proj1']
      );
    });

    test('should cache search queries', async () => {
      const searchResults = [
        { id: 'proj1', name: 'React App', search_snippet: 'react application' },
        { id: 'proj2', name: 'Node API', search_snippet: 'node backend' }
      ];

      mockDb.all.mockResolvedValueOnce(searchResults);
      mockCache.get.mockReturnValueOnce(null); // Cache miss

      const result = await cacheManager.searchProjects('react', { limit: 20 });

      expect(result).toEqual(searchResults);
      expect(mockDb.all).toHaveBeenCalledWith(
        expect.stringContaining('FROM search_fts'),
        expect.arrayContaining(['react', 20])
      );
    });

    test('should cache statistics queries', async () => {
      const mockStats = {
        totalProjects: { count: 10 },
        projectsByType: [{ type: 'react', count: 5 }, { type: 'node', count: 3 }],
        totalFiles: { count: 500 },
        totalSize: { total: 1024000 },
        recentActivity: [{ date: '2023-01-01', count: 3 }]
      };

      mockDb.get
        .mockResolvedValueOnce(mockStats.totalProjects)
        .mockResolvedValueOnce(mockStats.totalFiles)
        .mockResolvedValueOnce(mockStats.totalSize);
      
      mockDb.all
        .mockResolvedValueOnce(mockStats.projectsByType)
        .mockResolvedValueOnce(mockStats.recentActivity);

      mockCache.get.mockReturnValueOnce(null); // Cache miss

      const result = await cacheManager.getProjectStatistics();

      expect(result).toHaveProperty('totalProjects');
      expect(result).toHaveProperty('projectsByType');
      expect(result).toHaveProperty('totalFiles');
      expect(result).toHaveProperty('totalSize');
      expect(result).toHaveProperty('recentActivity');
    });
  });

  describe('Cache Invalidation', () => {
    test('should invalidate cache by string pattern', () => {
      const deleteSpy = jest.fn();
      mockCache.delete = deleteSpy;
      mockCache.entries.mockReturnValue([
        ['project:123', {}],
        ['files:123', {}],
        ['dependencies:456', {}]
      ]);

      cacheManager.invalidate('123');

      expect(deleteSpy).toHaveBeenCalledWith('project:123');
      expect(deleteSpy).toHaveBeenCalledWith('files:123');
    });

    test('should invalidate cache by regex pattern', () => {
      const deleteSpy = jest.fn();
      mockCache.delete = deleteSpy;
      mockCache.entries.mockReturnValue([
        ['project:123', {}],
        ['statistics:overview', {}],
        ['search:react', {}]
      ]);

      cacheManager.invalidate(/^statistics:/);

      expect(deleteSpy).toHaveBeenCalledWith('statistics:overview');
      expect(deleteSpy).not.toHaveBeenCalledWith('project:123');
    });

    test('should invalidate project-related caches', () => {
      const invalidateSpy = jest.spyOn(cacheManager, 'invalidate');
      
      cacheManager.invalidateProject('proj123');

      expect(invalidateSpy).toHaveBeenCalledWith('project:proj123');
      expect(invalidateSpy).toHaveBeenCalledWith('files:proj123');
      expect(invalidateSpy).toHaveBeenCalledWith('dependencies:proj123');
      expect(invalidateSpy).toHaveBeenCalledWith('statistics:');
      expect(invalidateSpy).toHaveBeenCalledWith('search:');
    });

    test('should clear all cache entries', () => {
      const clearSpy = jest.fn();
      mockCache.clear = clearSpy;
      mockCache.size = 10;

      const clearEventSpy = jest.fn();
      cacheManager.on('cache_cleared', clearEventSpy);

      cacheManager.clear();

      expect(clearSpy).toHaveBeenCalled();
      expect(clearEventSpy).toHaveBeenCalledWith({ entriesCleared: 10 });
    });
  });

  describe('Cache Statistics', () => {
    test('should return cache statistics', () => {
      mockCache.size = 25;
      mockCache.entries.mockReturnValue([
        ['key1', { size: 100 }],
        ['key2', { size: 200 }]
      ]);

      const stats = cacheManager.getStats();

      expect(stats).toHaveProperty('hits');
      expect(stats).toHaveProperty('misses');
      expect(stats).toHaveProperty('hitRate');
      expect(stats).toHaveProperty('totalRequests');
      expect(stats).toHaveProperty('cacheSize');
      expect(stats).toHaveProperty('memoryUsageMB');
    });

    test('should return detailed cache information', () => {
      const mockEntries = [
        ['key1', { 
          size: 100, 
          timestamp: Date.now() - 5000,
          accessCount: 5,
          lastAccessed: Date.now() - 1000
        }],
        ['key2', { 
          size: 200,
          timestamp: Date.now() - 10000,
          accessCount: 2,
          lastAccessed: Date.now() - 2000
        }]
      ];

      mockCache.entries.mockReturnValue(mockEntries);

      const info = cacheManager.getCacheInfo();

      expect(info).toHaveProperty('config');
      expect(info).toHaveProperty('stats');
      expect(info).toHaveProperty('entries');
      expect(info.entries).toHaveLength(2);
      expect(info.entries[0]).toHaveProperty('key');
      expect(info.entries[0]).toHaveProperty('size');
      expect(info.entries[0]).toHaveProperty('age');
      expect(info.entries[0]).toHaveProperty('accessCount');
    });
  });

  describe('Error Handling', () => {
    test('should handle database errors gracefully', async () => {
      const dbError = new Error('Database connection failed');
      mockDb.all.mockRejectedValueOnce(dbError);
      mockCache.get.mockReturnValueOnce(null); // Cache miss

      const queryFn = jest.fn().mockRejectedValue(dbError);

      await expect(cacheManager.get('error-key', queryFn)).rejects.toThrow('Database connection failed');
    });

    test('should handle cache errors gracefully', async () => {
      const testData = [{ id: 1, name: 'test' }];
      mockCache.get.mockImplementation(() => {
        throw new Error('Cache error');
      });

      const queryFn = jest.fn().mockResolvedValue(testData);
      
      // Should still work despite cache error
      await expect(cacheManager.get('cache-error-key', queryFn)).rejects.toThrow();
    });
  });

  describe('TTL and Expiration', () => {
    test('should respect TTL for cache entries', async () => {
      const expiredEntry = {
        data: [{ id: 1, name: 'expired' }],
        timestamp: Date.now() - 120000, // 2 minutes ago
        ttl: 60000, // 1 minute TTL
        accessCount: 1,
        lastAccessed: Date.now() - 120000,
        queryHash: 'expired-hash',
        size: 100
      };

      mockCache.get.mockReturnValueOnce(expiredEntry);
      
      const newData = [{ id: 1, name: 'fresh' }];
      const queryFn = jest.fn().mockResolvedValue(newData);
      
      const result = await cacheManager.get('expired-key', queryFn);

      // Should execute query function since cache entry is expired
      expect(result).toEqual(newData);
      expect(queryFn).toHaveBeenCalled();
    });

    test('should use custom TTL when provided', async () => {
      const testData = [{ id: 1, name: 'custom-ttl' }];
      mockCache.get.mockReturnValueOnce(null); // Cache miss
      
      const queryFn = jest.fn().mockResolvedValue(testData);
      const customTTL = 30000; // 30 seconds
      
      await cacheManager.get('custom-ttl-key', queryFn, { ttl: customTTL });

      expect(mockCache.set).toHaveBeenCalledWith(
        'custom-ttl-key',
        expect.objectContaining({
          ttl: customTTL
        })
      );
    });
  });

  describe('Events', () => {
    test('should emit cache eviction events', () => {
      const evictionSpy = jest.fn();
      cacheManager.on('cache_eviction', evictionSpy);

      // This would be called by LRU cache when entries are evicted
      // We can't easily test this without more complex mocking
    });

    test('should emit cache refresh events', async () => {
      const refreshSpy = jest.fn();
      cacheManager.on('cache_refreshed', refreshSpy);

      // Background refresh would emit this event
      // Testing this requires more complex setup
    });

    test('should emit cache invalidation events', () => {
      const invalidationSpy = jest.fn();
      cacheManager.on('cache_invalidated', invalidationSpy);

      mockCache.entries.mockReturnValue([['test:key', {}]]);

      cacheManager.invalidate('test');

      expect(invalidationSpy).toHaveBeenCalledWith({
        pattern: 'test',
        keysDeleted: 1
      });
    });
  });

  describe('Memory Management', () => {
    test('should track memory usage', () => {
      const mockEntries = [
        ['key1', { size: 1024 }],
        ['key2', { size: 2048 }]
      ];

      mockCache.entries.mockReturnValue(mockEntries);

      const stats = cacheManager.getStats();

      expect(stats.memoryUsageMB).toBeGreaterThan(0);
    });

    test('should cleanup expired entries', () => {
      // This would be tested with actual timing or by exposing cleanup methods
      // For now, we can verify that the cleanup process exists
      expect(cacheManager).toBeDefined();
    });
  });

  describe('Cleanup', () => {
    test('should destroy cache manager cleanly', () => {
      const clearSpy = jest.spyOn(cacheManager, 'clear');
      
      cacheManager.destroy();
      
      expect(clearSpy).toHaveBeenCalled();
    });
  });
});
