# Project Inventory Voice App - Project Structure

This document outlines the complete structure of the Project Inventory Voice App, an Electron + React + TypeScript application with voice processing capabilities.

## Root Directory Structure

```
project-inventory-voice-app/
├── 📁 src/                          # Source code directory
│   ├── 📁 main/                     # Electron main process
│   ├── 📁 renderer/                 # React renderer process
│   ├── 📁 shared/                   # Shared code between processes
│   ├── 📁 types/                    # TypeScript type definitions
│   └── 📁 tests/                    # Test files and utilities
├── 📁 dist/                         # Compiled output
├── 📁 build/                        # Build configuration files
├── 📁 scripts/                      # Build and utility scripts
├── 📁 docs/                         # Documentation
├── 📁 assets/                       # Static assets
├── 📁 resources/                    # Application resources
└── 📄 Configuration files           # Package.json, tsconfig, etc.
```

## Main Process Structure (`src/main/`)

The main process handles the Electron application lifecycle, native APIs, and backend logic.

```
src/main/
├── 📄 main.ts                       # Application entry point
├── 📄 preload.ts                    # Preload script for IPC
├── 📁 database/                     # Database layer
│   ├── 📄 DatabaseConnection.ts     # SQLite connection manager
│   ├── 📄 schema.sql               # Database schema
│   └── 📄 migrations/              # Database migrations
├── 📁 scanner/                      # File system scanning
│   ├── 📄 FileSystemScanner.ts     # Directory scanner
│   ├── 📄 ProjectTypeDetector.ts   # Project type detection
│   └── 📄 FileWatcher.ts           # Real-time file watching
├── 📁 analyzer/                     # Content analysis
│   ├── 📄 ContentAnalyzer.ts       # File content analyzer
│   ├── 📄 DependencyParser.ts      # Dependency extraction
│   ├── 📄 LanguageDetector.ts      # Programming language detection
│   └── 📄 DocumentationParser.ts   # Documentation parser
├── 📁 voice/                        # Voice processing
│   ├── 📄 SpeechRecognitionService.ts # Speech-to-text
│   ├── 📄 NaturalLanguageProcessor.ts # NLP processing
│   └── 📄 VoiceCommandHandler.ts   # Command processing
├── 📁 context/                      # Context analysis
│   ├── 📄 ProjectMatcher.ts        # Project matching
│   ├── 📄 VectorSimilaritySearch.ts # Semantic search
│   └── 📄 UserInteractionHistory.ts # History analysis
├── 📁 handlers/                     # Command handlers
│   ├── 📄 ProjectNavigationHandler.ts
│   ├── 📄 FileOperationHandler.ts
│   └── 📄 MaintenanceHandler.ts
├── 📁 privacy/                      # Privacy and security
│   ├── 📄 VoiceDataPrivacyManager.ts
│   ├── 📄 LocalVoiceProcessingService.ts
│   └── 📄 SecurityManager.ts
├── 📁 performance/                  # Performance optimization
│   ├── 📄 MemoryManager.ts         # Memory optimization
│   ├── 📄 BackgroundProcessingManager.ts
│   ├── 📄 DatabaseQueryOptimizer.ts
│   ├── 📄 ResourceOptimizer.ts     # Resource coordination
│   └── 📄 worker.js                # Background worker
├── 📁 config/                       # Configuration management
│   ├── 📄 ConfigurationManager.ts  # Settings management
│   └── 📄 defaultConfig.json       # Default configuration
└── 📁 ipc/                         # Inter-process communication
    ├── 📄 IPCHandler.ts            # IPC event handlers
    └── 📄 IPCChannels.ts           # Channel definitions
```

## Renderer Process Structure (`src/renderer/`)

The renderer process contains the React-based user interface.

```
src/renderer/
├── 📄 index.tsx                     # React entry point
├── 📄 App.tsx                       # Main App component
├── 📄 index.html                    # HTML template
├── 📁 components/                   # React components
│   ├── 📄 Dashboard.tsx             # Main dashboard
│   ├── 📄 ProjectList.tsx           # Project listing
│   ├── 📄 VoiceInteraction.tsx      # Voice interface
│   ├── 📄 Analytics.tsx             # Analytics dashboard
│   ├── 📄 Navigation.tsx            # Navigation sidebar
│   ├── 📁 settings/                 # Settings components
│   │   ├── 📄 Settings.tsx
│   │   ├── 📄 PrivacySettings.tsx
│   │   ├── 📄 VoiceSettings.tsx
│   │   └── 📄 ScannerSettings.tsx
│   ├── 📁 project/                  # Project components
│   │   ├── 📄 ProjectCard.tsx
│   │   ├── 📄 ProjectDetails.tsx
│   │   └── 📄 ProjectStats.tsx
│   └── 📁 ui/                       # Reusable UI components
│       ├── 📄 Button.tsx
│       ├── 📄 Card.tsx
│       ├── 📄 Input.tsx
│       ├── 📄 Modal.tsx
│       ├── 📄 LoadingSpinner.tsx
│       ├── 📄 ErrorFallback.tsx
│       └── 📄 ...
├── 📁 contexts/                     # React contexts
│   ├── 📄 NotificationContext.tsx   # Notifications
│   ├── 📄 VoiceContext.tsx          # Voice state
│   ├── 📄 ConfigContext.tsx         # Configuration
│   └── 📄 ProjectContext.tsx        # Project data
├── 📁 hooks/                        # Custom React hooks
│   ├── 📄 useElectronAPI.ts         # Electron API hook
│   ├── 📄 useVoiceCommands.ts       # Voice commands
│   ├── 📄 useProjects.ts            # Project management
│   └── 📄 usePerformance.ts         # Performance monitoring
├── 📁 styles/                       # CSS and styling
│   ├── 📄 globals.css               # Global styles
│   ├── 📄 components.css            # Component styles
│   └── 📄 themes.css                # Theme definitions
└── 📁 utils/                        # Utility functions
    ├── 📄 formatting.ts             # Data formatting
    ├── 📄 validation.ts             # Input validation
    └── 📄 helpers.ts                # General helpers
```

## Shared Code Structure (`src/shared/`)

Shared code used by both main and renderer processes.

```
src/shared/
├── 📁 types/                        # Shared TypeScript types
│   ├── 📄 Project.ts                # Project interfaces
│   ├── 📄 VoiceInteraction.ts       # Voice types
│   ├── 📄 Configuration.ts          # Config types
│   └── 📄 Common.ts                 # Common interfaces
├── 📁 constants/                    # Application constants
│   ├── 📄 IPCChannels.ts            # IPC channel names
│   ├── 📄 FileTypes.ts              # File type definitions
│   └── 📄 Commands.ts               # Voice commands
├── 📁 utils/                        # Shared utilities
│   ├── 📄 validation.ts             # Data validation
│   ├── 📄 formatting.ts             # Data formatting
│   └── 📄 encryption.ts             # Encryption helpers
└── 📁 models/                       # Data models
    ├── 📄 ProjectModel.ts            # Project data model
    ├── 📄 FileModel.ts               # File data model
    └── 📄 VoiceModel.ts              # Voice data model
```

## Test Structure (`src/tests/`)

Comprehensive testing setup for all application components.

```
src/tests/
├── 📁 unit/                         # Unit tests
│   ├── 📄 scanner.test.ts           # Scanner tests
│   ├── 📄 analyzer.test.ts          # Analyzer tests
│   ├── 📄 voice.test.ts             # Voice processing tests
│   ├── 📄 privacy.test.ts           # Privacy tests
│   ├── 📄 memory.test.ts            # Memory management tests
│   └── 📄 database.test.ts          # Database tests
├── 📁 integration/                  # Integration tests
│   ├── 📄 voice-pipeline.test.ts    # Voice processing pipeline
│   ├── 📄 project-scanning.test.ts  # Project scanning flow
│   └── 📄 ipc-communication.test.ts # IPC tests
├── 📁 e2e/                          # End-to-end tests
│   ├── 📄 app.spec.ts               # Main app functionality
│   ├── 📄 voice-commands.spec.ts    # Voice command testing
│   └── 📄 project-management.spec.ts # Project management
├── 📁 mocks/                        # Test mocks and fixtures
│   ├── 📄 projects/                 # Sample project structures
│   ├── 📄 electron.ts               # Electron API mocks
│   └── 📄 voice.ts                  # Voice API mocks
├── 📁 fixtures/                     # Test data
│   ├── 📄 sampleProjects.json       # Sample project data
│   └── 📄 voiceCommands.json        # Sample voice commands
└── 📄 setupTests.ts                 # Test configuration
```

## Configuration Files

```
Root Directory:
├── 📄 package.json                  # Dependencies and scripts
├── 📄 tsconfig.json                 # TypeScript configuration
├── 📄 electron-builder.json         # Build configuration
├── 📄 webpack.main.config.js        # Main process webpack
├── 📄 webpack.renderer.config.js    # Renderer process webpack
├── 📄 jest.config.js                # Unit test configuration
├── 📄 jest.integration.config.json  # Integration test config
├── 📄 playwright.config.ts          # E2E test configuration
├── 📄 .eslintrc.js                  # ESLint configuration
├── 📄 .gitignore                    # Git ignore rules
└── 📄 README.md                     # Project documentation
```

## Build and Scripts Directory

```
build/
├── 📄 entitlements.mac.plist        # macOS entitlements
├── 📄 installer.nsh                 # Windows installer script
└── 📄 icons/                        # Application icons

scripts/
├── 📄 release.sh                    # Release automation script
├── 📄 build-windows.bat             # Windows build script
├── 📄 platform-dist.js              # Platform distribution helper
└── 📄 test-runner.js                # Test execution script
```

## Documentation Directory

```
docs/
├── 📄 API_DOCUMENTATION.md          # Complete API documentation
├── 📄 USER_MANUAL.md                # User manual and guides
├── 📄 VOICE_COMMANDS.md             # Voice command reference
├── 📄 TROUBLESHOOTING.md            # Troubleshooting guide
├── 📄 DEVELOPMENT.md                # Development setup
├── 📄 DEPLOYMENT.md                 # Deployment instructions
└── 📄 ARCHITECTURE.md               # Architecture overview
```

## Assets and Resources

```
assets/
├── 📁 icons/                        # Application icons
│   ├── 📄 icon.ico                  # Windows icon
│   ├── 📄 icon.icns                 # macOS icon
│   └── 📄 icon-*.png                # Various PNG sizes
├── 📁 fonts/                        # Custom fonts
└── 📁 images/                       # UI images and graphics

resources/
├── 📄 app-update.yml                # Auto-updater configuration
└── 📄 license.txt                   # License file
```

## Key Features Implemented

### ✅ Core Functionality
- **Project Discovery**: Automatic scanning and categorization of development projects
- **Voice Commands**: Natural language voice control for all application functions
- **Real-time Monitoring**: File system watching for project changes
- **Privacy Controls**: Comprehensive privacy management with GDPR compliance
- **Performance Optimization**: Memory management and background processing
- **Cross-platform Support**: Windows, macOS, and Linux compatibility

### ✅ Advanced Features
- **AI-Powered NLP**: Intent classification and entity extraction
- **Semantic Search**: Vector-based project matching
- **Local Voice Processing**: Privacy-focused local speech recognition
- **Database Optimization**: Query optimization and caching
- **Memory Management**: Automatic garbage collection and leak detection
- **Resource Coordination**: Intelligent resource allocation and scaling

### ✅ Development Features
- **Comprehensive Testing**: Unit, integration, and E2E tests
- **Type Safety**: Full TypeScript implementation
- **Build Automation**: Cross-platform build pipeline
- **Code Quality**: ESLint, Prettier, and automated checks
- **Documentation**: Complete API and user documentation

## Technology Stack

- **Frontend**: React 18 + TypeScript + CSS3
- **Backend**: Electron 26 + Node.js 18
- **Database**: SQLite3 with full-text search
- **Voice Processing**: Web Speech API + OpenAI API
- **Testing**: Jest + Playwright + React Testing Library
- **Build**: Webpack 5 + Electron Builder
- **CI/CD**: GitHub Actions for automated builds and releases

## Getting Started

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Development Mode**:
   ```bash
   npm run start:dev
   ```

3. **Build Application**:
   ```bash
   npm run build
   ```

4. **Run Tests**:
   ```bash
   npm run test
   ```

5. **Package for Distribution**:
   ```bash
   npm run dist
   ```

The application is now fully structured and ready for development and deployment across all supported platforms.