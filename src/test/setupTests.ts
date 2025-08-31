// Test setup file for Jest

// Create global window object for Node.js test environment
global.window = global.window || {
  electronAPI: {},
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  dispatchEvent: jest.fn(),
  confirm: jest.fn().mockReturnValue(true),
  alert: jest.fn(),
  location: { href: '' },
  navigator: { userAgent: 'test' }
} as any;

// Mock Electron APIs
const mockElectronAPI = {
  config: {
    get: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue(undefined)
  },
  database: {
    getProjects: jest.fn().mockResolvedValue([]),
    getProject: jest.fn().mockResolvedValue(null),
    searchProjects: jest.fn().mockResolvedValue({ items: [], total: 0, hasMore: false, took: 0 })
  },
  scanner: {
    start: jest.fn().mockResolvedValue(undefined),
    stop: jest.fn().mockResolvedValue(undefined),
    getStatus: jest.fn().mockResolvedValue({ isScanning: false, progress: {} }),
    onProgress: jest.fn(),
    onComplete: jest.fn()
  },
  voice: {
    startListening: jest.fn().mockResolvedValue(undefined),
    stopListening: jest.fn().mockResolvedValue(undefined),
    processCommand: jest.fn().mockResolvedValue({ text: 'Mock response', confidence: 1.0, executionTime: 100 }),
    onTranscription: jest.fn(),
    onResponse: jest.fn()
  },
  dialog: {
    selectDirectory: jest.fn().mockResolvedValue([])
  },
  file: {
    openProject: jest.fn().mockResolvedValue(undefined),
    openFile: jest.fn().mockResolvedValue(undefined)
  },
  menu: {
    onScanProjects: jest.fn(),
    onOpenSettings: jest.fn(),
    onStartVoice: jest.fn(),
    onStopVoice: jest.fn(),
    onShowDashboard: jest.fn(),
    onShowProjects: jest.fn(),
    onShowAnalytics: jest.fn()
  },
  removeAllListeners: jest.fn()
};

// Set up global window object for tests
Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true
});

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  warn: jest.fn(),
  error: jest.fn(),
  log: jest.fn(),
  info: jest.fn()
};

// Set up any other global mocks or configurations here
beforeEach(() => {
  // Clear all mocks before each test
  jest.clearAllMocks();
});