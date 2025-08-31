/**
 * Test Configuration
 * Centralized configuration for all testing scenarios and settings
 */

export const TestConfig = {
  // Environment settings
  environment: {
    testDataDir: './test-data',
    testProjectsDir: './test-projects',
    testDatabasePath: './test-data/test-inventory.db',
    logLevel: 'info',
    timeout: {
      unit: 5000,
      integration: 15000,
      e2e: 30000
    }
  },

  // Mock data generation settings
  mockData: {
    projectCount: 15,
    filesPerProject: 25,
    voiceInteractionsCount: 100,
    dependenciesPerProject: 12,
    maxProjectSize: 100, // MB
    projectTypes: ['react', 'vue', 'node', 'python', 'other'],
    technologies: [
      'React', 'Vue.js', 'Node.js', 'Python', 'TypeScript', 
      'JavaScript', 'Express', 'Flask', 'Django', 'MongoDB'
    ]
  },

  // Voice testing configuration
  voice: {
    mockProvider: true,
    testCommands: [
      'list all projects',
      'open React project',
      'show me Python projects',
      'analyze Node.js backend',
      'find TypeScript files',
      'scan project directory'
    ],
    confidenceLevels: {
      high: 0.9,
      medium: 0.7,
      low: 0.5,
      threshold: 0.6
    },
    languages: ['en-US', 'en-GB'],
    testAudioFiles: {
      clear: './test-assets/audio/clear-command.wav',
      noisy: './test-assets/audio/noisy-command.wav',
      accented: './test-assets/audio/accented-command.wav'
    }
  },

  // Performance testing thresholds
  performance: {
    maxResponseTime: 1000, // ms
    maxMemoryUsage: 512, // MB
    maxCpuUsage: 80, // percentage
    scanPerformance: {
      maxTimePerProject: 5000, // ms
      maxTimePerFile: 100, // ms
      maxConcurrentScans: 5
    },
    voiceProcessing: {
      maxRecognitionTime: 3000, // ms
      maxNlpProcessingTime: 500, // ms
      maxCommandExecutionTime: 2000 // ms
    }
  },

  // Test project templates
  projectTemplates: {
    react: {
      name: 'react-test-app',
      structure: [
        'src/components',
        'src/pages', 
        'src/hooks',
        'src/utils',
        'public',
        'tests'
      ],
      files: [
        'package.json',
        'tsconfig.json',
        'src/App.tsx',
        'src/index.tsx',
        'README.md'
      ],
      dependencies: [
        'react@^18.2.0',
        'react-dom@^18.2.0',
        'typescript@^5.0.0'
      ]
    },
    node: {
      name: 'node-test-api',
      structure: [
        'src/controllers',
        'src/models',
        'src/routes',
        'src/middleware',
        'tests'
      ],
      files: [
        'package.json',
        'src/server.js',
        'src/app.js',
        '.env.example',
        'README.md'
      ],
      dependencies: [
        'express@^4.18.2',
        'mongoose@^7.0.0',
        'cors@^2.8.5'
      ]
    },
    python: {
      name: 'python-test-service',
      structure: [
        'src',
        'tests',
        'docs',
        'config'
      ],
      files: [
        'requirements.txt',
        'setup.py',
        'src/app.py',
        'src/utils.py',
        'README.md'
      ],
      dependencies: [
        'flask==2.3.3',
        'pandas==2.1.3',
        'numpy==1.25.2'
      ]
    }
  },

  // Database testing configuration
  database: {
    testSchema: './src/main/database/schema.sql',
    seedData: true,
    cleanBetweenTests: true,
    transactions: true,
    backupBeforeTests: false
  },

  // File system testing
  fileSystem: {
    testDirectories: [
      './test-projects/react-ecommerce-frontend',
      './test-projects/node-blog-api', 
      './test-projects/python-data-analytics'
    ],
    excludePatterns: [
      'node_modules',
      '.git',
      '*.log',
      'dist',
      'build',
      '__pycache__'
    ],
    includePatterns: [
      '*.js',
      '*.ts',
      '*.tsx',
      '*.py',
      '*.json',
      '*.md'
    ],
    maxFileSize: 10 * 1024 * 1024, // 10MB
    maxDirectoryDepth: 10
  },

  // UI testing with Playwright
  ui: {
    browsers: ['chromium'],
    headless: true,
    viewport: { width: 1280, height: 720 },
    baseURL: 'http://localhost:3000',
    testTimeout: 30000,
    screenshots: {
      mode: 'only-on-failure',
      fullPage: true
    },
    video: {
      mode: 'retain-on-failure',
      size: { width: 640, height: 480 }
    },
    trace: 'on-first-retry'
  },

  // Integration testing scenarios
  integration: {
    scenarios: [
      {
        name: 'complete_workflow',
        description: 'Full app workflow from scan to voice command',
        steps: ['initialize', 'scan', 'voice_command', 'verify_result']
      },
      {
        name: 'voice_pipeline',
        description: 'Complete voice processing pipeline',
        steps: ['speech_recognition', 'nlp_processing', 'command_execution']
      },
      {
        name: 'project_analysis',
        description: 'Project scanning and analysis workflow',
        steps: ['scan_projects', 'analyze_structure', 'extract_dependencies']
      }
    ]
  },

  // Error simulation for testing
  errorSimulation: {
    networkErrors: true,
    fileSystemErrors: true,
    databaseErrors: true,
    voiceRecognitionErrors: true,
    permissionErrors: true,
    timeoutErrors: true
  },

  // Test data validation rules
  validation: {
    project: {
      requiredFields: ['id', 'name', 'type', 'path'],
      maxNameLength: 100,
      validTypes: ['react', 'vue', 'node', 'python', 'other'],
      pathFormat: /^[a-zA-Z0-9\/\-_\.]+$/
    },
    voiceInteraction: {
      requiredFields: ['id', 'timestamp', 'transcript', 'intent'],
      minConfidence: 0.0,
      maxConfidence: 1.0,
      maxTranscriptLength: 500
    },
    file: {
      requiredFields: ['id', 'projectId', 'name', 'path', 'size'],
      maxFileSize: 100 * 1024 * 1024, // 100MB
      validExtensions: [
        '.js', '.ts', '.tsx', '.jsx',
        '.py', '.java', '.cpp', '.c',
        '.html', '.css', '.scss',
        '.json', '.xml', '.yaml', '.yml',
        '.md', '.txt', '.sql'
      ]
    }
  },

  // Cleanup configuration
  cleanup: {
    removeTestProjects: true,
    removeTestData: true,
    removeTestDatabase: true,
    removeLogs: false,
    removeScreenshots: false,
    archiveResults: true
  }
};

export type TestConfigType = typeof TestConfig;