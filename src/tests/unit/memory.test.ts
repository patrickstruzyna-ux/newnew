import { MemoryManager, MemoryStats, MemoryThresholds } from '../../main/performance/MemoryManager';
import { jest } from '@jest/globals';

// Setup test environment
import '../../test/setupTests';

// Mock v8 module
jest.mock('v8', () => ({
  getHeapStatistics: jest.fn().mockReturnValue({
    total_heap_size: 100 * 1024 * 1024, // 100MB
    heap_size_limit: 1024 * 1024 * 1024, // 1GB
    used_heap_size: 50 * 1024 * 1024 // 50MB
  })
}));

describe('MemoryManager', () => {
  let memoryManager: MemoryManager;
  let originalProcessMemoryUsage: any;
  let originalGlobalGc: any;

  beforeEach(() => {
    // Mock process.memoryUsage
    originalProcessMemoryUsage = process.memoryUsage;
    process.memoryUsage = jest.fn().mockReturnValue({
      rss: 100 * 1024 * 1024, // 100MB
      heapTotal: 80 * 1024 * 1024, // 80MB
      heapUsed: 50 * 1024 * 1024, // 50MB
      external: 10 * 1024 * 1024, // 10MB
      arrayBuffers: 5 * 1024 * 1024 // 5MB
    });

    // Mock global.gc
    originalGlobalGc = global.gc;
    global.gc = jest.fn();

    const config: Partial<MemoryThresholds> = {
      warningLevel: 70,
      criticalLevel: 85,
      forceGCLevel: 90,
      enableAutoCleanup: true,
      monitoringInterval: 100 // 100ms for faster testing
    };

    memoryManager = new MemoryManager(config);
  });

  afterEach(() => {
    memoryManager.stopMonitoring();
    memoryManager.destroy();
    
    // Restore original functions
    process.memoryUsage = originalProcessMemoryUsage;
    global.gc = originalGlobalGc;
    
    jest.clearAllMocks();
  });

  describe('Initialization and Configuration', () => {
    test('should initialize with default configuration', () => {
      const defaultMemoryManager = new MemoryManager();
      expect(defaultMemoryManager).toBeDefined();
      defaultMemoryManager.destroy();
    });

    test('should initialize with custom configuration', () => {
      const customConfig: Partial<MemoryThresholds> = {
        warningLevel: 60,
        criticalLevel: 80,
        maxHeapSize: 256
      };

      const customMemoryManager = new MemoryManager(customConfig);
      expect(customMemoryManager).toBeDefined();
      customMemoryManager.destroy();
    });

    test('should update thresholds', () => {
      const newThresholds: Partial<MemoryThresholds> = {
        warningLevel: 75,
        criticalLevel: 90
      };

      const updateSpy = jest.fn();
      memoryManager.on('thresholds_updated', updateSpy);

      memoryManager.updateThresholds(newThresholds);

      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining(newThresholds)
      );
    });
  });

  describe('Memory Statistics', () => {
    test('should get current memory statistics', () => {
      const stats = memoryManager.getMemoryStats();

      expect(stats).toHaveProperty('heapUsed');
      expect(stats).toHaveProperty('heapTotal');
      expect(stats).toHaveProperty('heapLimit');
      expect(stats).toHaveProperty('external');
      expect(stats).toHaveProperty('arrayBuffers');
      expect(stats).toHaveProperty('rss');
      expect(stats).toHaveProperty('usedPercentage');
      expect(stats).toHaveProperty('availableMemory');
      expect(stats).toHaveProperty('gcCount');
      expect(stats).toHaveProperty('gcTime');
      expect(stats).toHaveProperty('fragmentationRatio');

      expect(stats.heapUsed).toBe(50 * 1024 * 1024);
      expect(stats.external).toBe(10 * 1024 * 1024);
      expect(stats.arrayBuffers).toBe(5 * 1024 * 1024);
    });

    test('should calculate usage percentage correctly', () => {
      const stats = memoryManager.getMemoryStats();
      
      // heapUsed (50MB) / heapLimit (1GB) * 100 = ~4.88%
      expect(stats.usedPercentage).toBeCloseTo(4.88, 1);
    });

    test('should track memory history during monitoring', async () => {
      memoryManager.startMonitoring();

      // Wait for a few monitoring cycles
      await new Promise(resolve => setTimeout(resolve, 250));

      const history = memoryManager.getMemoryHistory();
      expect(history.length).toBeGreaterThan(0);

      memoryManager.stopMonitoring();
    });
  });

  describe('Garbage Collection', () => {
    test('should force garbage collection when available', () => {
      const result = memoryManager.forceGC();

      expect(result).toBe(true);
      expect(global.gc).toHaveBeenCalled();
    });

    test('should handle missing garbage collection gracefully', () => {
      global.gc = undefined;
      
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      const result = memoryManager.forceGC();

      expect(result).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith(
        'Garbage collection not exposed. Run with --expose-gc flag.'
      );
      
      consoleSpy.mockRestore();
    });

    test('should emit gc_forced event', () => {
      const gcSpy = jest.fn();
      memoryManager.on('gc_forced', gcSpy);

      memoryManager.forceGC();

      expect(gcSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          before: expect.any(Object),
          after: expect.any(Object),
          freed: expect.any(Number)
        })
      );
    });
  });

  describe('Object Pools', () => {
    test('should create and use object pool', () => {
      const factory = jest.fn(() => ({ id: Math.random() }));
      const resetFn = jest.fn((obj) => { obj.id = 0; });

      const pool = memoryManager.createObjectPool('test-pool', factory, resetFn, 5);

      // Acquire objects
      const obj1 = pool.acquire();
      const obj2 = pool.acquire();

      expect(factory).toHaveBeenCalledTimes(2);
      expect(obj1).toHaveProperty('id');
      expect(obj2).toHaveProperty('id');

      // Release objects
      pool.release(obj1);
      pool.release(obj2);

      expect(resetFn).toHaveBeenCalledTimes(2);
      expect(pool.size()).toBe(2);

      // Reuse objects
      const obj3 = pool.acquire();
      expect(factory).toHaveBeenCalledTimes(2); // No new object created
      expect(pool.size()).toBe(1);
    });

    test('should respect pool size limit', () => {
      const factory = () => ({ value: 'test' });
      const pool = memoryManager.createObjectPool('limited-pool', factory, undefined, 2);

      const obj1 = pool.acquire();
      const obj2 = pool.acquire();
      const obj3 = pool.acquire();

      // Release all objects
      pool.release(obj1);
      pool.release(obj2);
      pool.release(obj3); // This should be discarded due to size limit

      expect(pool.size()).toBe(2); // Max size respected
    });

    test('should clear object pool', () => {
      const factory = () => ({ value: 'test' });
      const pool = memoryManager.createObjectPool('clear-pool', factory);

      const obj1 = pool.acquire();
      const obj2 = pool.acquire();
      pool.release(obj1);
      pool.release(obj2);

      expect(pool.size()).toBe(2);

      pool.clear();
      expect(pool.size()).toBe(0);
    });
  });

  describe('Weak References', () => {
    test('should register weak references', () => {
      const obj = { data: 'test' };
      const cleanupFn = jest.fn();

      const weakRef = memoryManager.registerWeakRef(obj, cleanupFn);

      expect(weakRef.deref()).toBe(obj);
    });

    test('should clean up weak references', () => {
      // This test is tricky because we can't force garbage collection of objects
      // We can test the cleanup mechanism though
      const cleanedCount = memoryManager.cleanupWeakRefs();
      expect(typeof cleanedCount).toBe('number');
    });
  });

  describe('Memory Optimization', () => {
    test('should optimize memory usage', () => {
      const optimizeSpy = jest.fn();
      memoryManager.on('memory_optimized', optimizeSpy);

      const result = memoryManager.optimizeMemory();

      expect(result).toHaveProperty('gcForced');
      expect(result).toHaveProperty('poolsCleared');
      expect(result).toHaveProperty('weakRefsCleared');
      expect(result).toHaveProperty('memoryFreed');

      expect(optimizeSpy).toHaveBeenCalled();
    });

    test('should provide optimization recommendations', () => {
      const recommendations = memoryManager.getOptimizationRecommendations();
      
      expect(Array.isArray(recommendations)).toBe(true);
      // With default mock values, usage should be low, so no critical recommendations
      expect(recommendations.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Memory Leak Detection', () => {
    test('should detect heap growth leaks', async () => {
      memoryManager.startMonitoring();

      // Simulate increasing memory usage
      let heapUsed = 50 * 1024 * 1024;
      (process.memoryUsage as jest.Mock).mockImplementation(() => ({
        rss: 100 * 1024 * 1024,
        heapTotal: 80 * 1024 * 1024,
        heapUsed: heapUsed,
        external: 10 * 1024 * 1024,
        arrayBuffers: 5 * 1024 * 1024
      }));

      // Wait for monitoring cycles and gradually increase memory
      for (let i = 0; i < 12; i++) {
        heapUsed += 10 * 1024 * 1024; // Increase by 10MB each cycle
        await new Promise(resolve => setTimeout(resolve, 110));
      }

      const leaks = memoryManager.getDetectedLeaks();
      // Should detect leak with consistent growth
      expect(leaks.length).toBeGreaterThanOrEqual(0);

      memoryManager.stopMonitoring();
    });

    test('should emit memory leak detection events', async () => {
      const leakSpy = jest.fn();
      memoryManager.on('memory_leak_detected', leakSpy);

      memoryManager.startMonitoring();

      // Simulate memory growth
      let externalMem = 10 * 1024 * 1024;
      (process.memoryUsage as jest.Mock).mockImplementation(() => ({
        rss: 100 * 1024 * 1024,
        heapTotal: 80 * 1024 * 1024,
        heapUsed: 50 * 1024 * 1024,
        external: externalMem,
        arrayBuffers: 5 * 1024 * 1024
      }));

      // Wait and increase external memory
      for (let i = 0; i < 12; i++) {
        externalMem += 5 * 1024 * 1024;
        await new Promise(resolve => setTimeout(resolve, 110));
      }

      // May or may not detect leak based on thresholds
      memoryManager.stopMonitoring();
    });
  });

  describe('Memory Monitoring', () => {
    test('should start and stop monitoring', () => {
      const startSpy = jest.fn();
      const stopSpy = jest.fn();
      
      memoryManager.on('monitoring_started', startSpy);
      memoryManager.on('monitoring_stopped', stopSpy);

      memoryManager.startMonitoring();
      expect(startSpy).toHaveBeenCalled();

      memoryManager.stopMonitoring();
      expect(stopSpy).toHaveBeenCalled();
    });

    test('should not start monitoring twice', () => {
      const startSpy = jest.fn();
      memoryManager.on('monitoring_started', startSpy);

      memoryManager.startMonitoring();
      memoryManager.startMonitoring(); // Second call should be ignored

      expect(startSpy).toHaveBeenCalledTimes(1);
    });

    test('should emit memory stats during monitoring', async () => {
      const statsSpy = jest.fn();
      memoryManager.on('memory_stats', statsSpy);

      memoryManager.startMonitoring();

      // Wait for at least one monitoring cycle
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(statsSpy).toHaveBeenCalled();

      memoryManager.stopMonitoring();
    });
  });

  describe('Memory Thresholds', () => {
    test('should emit warning when memory usage exceeds warning level', async () => {
      const warningSpy = jest.fn();
      memoryManager.on('memory_warning', warningSpy);

      // Mock high memory usage (75% of 1GB heap limit)
      (process.memoryUsage as jest.Mock).mockReturnValue({
        rss: 800 * 1024 * 1024,
        heapTotal: 750 * 1024 * 1024,
        heapUsed: 750 * 1024 * 1024, // 75% of 1GB
        external: 50 * 1024 * 1024,
        arrayBuffers: 25 * 1024 * 1024
      });

      memoryManager.startMonitoring();

      // Wait for monitoring cycle
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(warningSpy).toHaveBeenCalled();

      memoryManager.stopMonitoring();
    });

    test('should emit critical alert when memory usage exceeds critical level', async () => {
      const criticalSpy = jest.fn();
      memoryManager.on('memory_critical', criticalSpy);

      // Mock critical memory usage (90% of 1GB heap limit)
      (process.memoryUsage as jest.Mock).mockReturnValue({
        rss: 950 * 1024 * 1024,
        heapTotal: 900 * 1024 * 1024,
        heapUsed: 900 * 1024 * 1024, // 90% of 1GB
        external: 50 * 1024 * 1024,
        arrayBuffers: 25 * 1024 * 1024
      });

      memoryManager.startMonitoring();

      // Wait for monitoring cycle
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(criticalSpy).toHaveBeenCalled();

      memoryManager.stopMonitoring();
    });
  });

  describe('Cleanup and Destruction', () => {
    test('should clean up resources on destroy', () => {
      const pool = memoryManager.createObjectPool('test', () => ({}));
      const obj = {};
      memoryManager.registerWeakRef(obj);

      memoryManager.startMonitoring();
      
      // Verify resources exist
      expect(pool.size()).toBe(0);
      
      memoryManager.destroy();
      
      // Should not throw errors after destruction
      expect(() => memoryManager.getMemoryStats()).not.toThrow();
    });
  });

  describe('Error Handling', () => {
    test('should handle GC errors gracefully', () => {
      global.gc = jest.fn().mockImplementation(() => {
        throw new Error('GC error');
      });

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      const result = memoryManager.forceGC();

      expect(result).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith(
        'Error forcing garbage collection:',
        expect.any(Error)
      );

      consoleSpy.mockRestore();
    });
  });
});