import { jest } from '@jest/globals';

// Global test setup for integration tests
beforeAll(async () => {
  // Set up global test environment
  process.env.NODE_ENV = 'test';
  process.env.TEST_MODE = 'integration';
  
  // Mock Electron modules that aren't available in test environment
  jest.mock('electron', () => ({
    app: {
      getPath: jest.fn().mockReturnValue('/tmp/test'),
      quit: jest.fn(),
      relaunch: jest.fn(),
      exit: jest.fn(),
      on: jest.fn(),
      removeAllListeners: jest.fn()
    },
    BrowserWindow: jest.fn().mockImplementation(() => ({
      loadFile: jest.fn(),
      webContents: {
        send: jest.fn(),
        on: jest.fn()
      },
      on: jest.fn(),
      isDestroyed: jest.fn().mockReturnValue(false),
      close: jest.fn()
    })),
    ipcMain: {
      handle: jest.fn(),
      on: jest.fn(),
      removeAllListeners: jest.fn()
    },
    ipcRenderer: {
      invoke: jest.fn(),
      on: jest.fn(),
      removeListener: jest.fn(),
      once: jest.fn()
    },
    contextBridge: {
      exposeInMainWorld: jest.fn()
    },
    dialog: {
      showMessageBox: jest.fn().mockResolvedValue({ response: 0 }),
      showErrorBox: jest.fn()
    },
    shell: {
      openPath: jest.fn().mockResolvedValue(''),
      openExternal: jest.fn().mockResolvedValue()
    }
  }));

  // Mock file system operations for consistent test environment
  jest.mock('fs-extra', () => ({
    ...jest.requireActual('fs-extra'),
    pathExists: jest.fn().mockResolvedValue(true),
    ensureDir: jest.fn().mockResolvedValue(undefined),
    readJson: jest.fn().mockResolvedValue({}),
    writeJson: jest.fn().mockResolvedValue(undefined),
    stat: jest.fn().mockResolvedValue({
      isDirectory: () => true,
      isFile: () => false,
      size: 1024,
      mtime: new Date(),
      atime: new Date()
    }),
    access: jest.fn().mockResolvedValue(undefined)
  }));

  // Mock database operations
  jest.mock('sqlite3', () => ({
    Database: jest.fn().mockImplementation(() => ({
      run: jest.fn((sql, params, callback) => callback && callback(null)),
      get: jest.fn((sql, params, callback) => callback && callback(null, {})),
      all: jest.fn((sql, params, callback) => callback && callback(null, [])),
      close: jest.fn((callback) => callback && callback(null)),
      serialize: jest.fn((callback) => callback && callback()),
      parallelize: jest.fn((callback) => callback && callback())
    }))
  }));

  // Mock OpenAI API
  jest.mock('openai', () => ({
    OpenAI: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: JSON.stringify({
                  intent: 'open_project',
                  entities: [{ type: 'technology', value: 'React' }],
                  confidence: 0.9
                })
              }
            }]
          })
        }
      },
      embeddings: {
        create: jest.fn().mockResolvedValue({
          data: [{
            embedding: new Array(1536).fill(0).map(() => Math.random())
          }]
        })
      }
    }))
  }));

  // Mock Chokidar file watcher
  jest.mock('chokidar', () => ({
    watch: jest.fn().mockReturnValue({
      on: jest.fn().mockReturnThis(),
      close: jest.fn().mockResolvedValue(undefined),
      add: jest.fn().mockReturnThis(),
      unwatch: jest.fn().mockReturnThis()
    })
  }));

  // Console.log capture for testing
  global.consoleLogs = [];
  const originalLog = console.log;
  console.log = (...args) => {
    global.consoleLogs.push(args.join(' '));
    originalLog(...args);
  };
});

afterEach(() => {
  // Clear console logs after each test
  global.consoleLogs = [];
  
  // Clear all timers
  jest.clearAllTimers();
  
  // Reset all mocks
  jest.clearAllMocks();
});

afterAll(async () => {
  // Cleanup after all tests
  jest.restoreAllMocks();
});

// Global test utilities
global.testUtils = {
  // Helper to create mock projects
  createMockProject: (overrides = {}) => ({
    id: `proj_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    name: 'Test Project',
    type: 'react',
    path: '/test/path',
    description: 'Test project description',
    tags: ['test'],
    lastModified: new Date(),
    fileCount: 100,
    dependencies: [],
    technologies: ['React'],
    ...overrides
  }),

  // Helper to create mock voice interactions
  createMockVoiceInteraction: (overrides = {}) => ({
    id: `voice_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    timestamp: new Date(),
    transcript: 'test command',
    intent: 'test_intent',
    confidence: 0.9,
    projectId: null,
    success: true,
    response: 'Test response',
    ...overrides
  }),

  // Helper to wait for async operations
  waitFor: (condition, timeout = 5000) => {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      const check = () => {
        if (condition()) {
          resolve(true);
        } else if (Date.now() - startTime > timeout) {
          reject(new Error('Timeout waiting for condition'));
        } else {
          setTimeout(check, 100);
        }
      };
      check();
    });
  },

  // Helper to simulate delay
  delay: (ms) => new Promise(resolve => setTimeout(resolve, ms))
};

// Custom matchers for voice processing tests
expect.extend({
  toHaveValidVoiceResult(received) {
    const required = ['success', 'message', 'executionTime', 'confidence', 'actionTaken'];
    const missing = required.filter(prop => !(prop in received));
    
    if (missing.length > 0) {
      return {
        message: () => `Expected voice result to have properties: ${missing.join(', ')}`,
        pass: false
      };
    }

    if (typeof received.success !== 'boolean') {
      return {
        message: () => 'Expected success to be boolean',
        pass: false
      };
    }

    if (typeof received.confidence !== 'number' || received.confidence < 0 || received.confidence > 1) {
      return {
        message: () => 'Expected confidence to be number between 0 and 1',
        pass: false
      };
    }

    return {
      message: () => 'Voice result is valid',
      pass: true
    };
  },

  toHaveMatchingProject(received, projectType) {
    if (!received.data || !received.data.project) {
      return {
        message: () => 'Expected result to have project data',
        pass: false
      };
    }

    if (received.data.project.type !== projectType) {
      return {
        message: () => `Expected project type ${projectType}, got ${received.data.project.type}`,
        pass: false
      };
    }

    return {
      message: () => 'Project type matches',
      pass: true
    };
  }
});

// Declare global types for TypeScript
declare global {
  namespace jest {
    interface Matchers<R> {
      toHaveValidVoiceResult(): R;
      toHaveMatchingProject(projectType: string): R;
    }
  }

  var consoleLogs: string[];
  var testUtils: {
    createMockProject: (overrides?: any) => any;
    createMockVoiceInteraction: (overrides?: any) => any;
    waitFor: (condition: () => boolean, timeout?: number) => Promise<boolean>;
    delay: (ms: number) => Promise<void>;
  };
}