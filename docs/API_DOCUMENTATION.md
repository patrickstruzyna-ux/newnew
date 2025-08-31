# Project Inventory Voice App - API Documentation

## Table of Contents

1. [Database Layer](#database-layer)
2. [File System Scanner](#file-system-scanner)
3. [Content Analyzer](#content-analyzer)
4. [Voice Processing Pipeline](#voice-processing-pipeline)
5. [Context Analysis Engine](#context-analysis-engine)
6. [Voice Command Handlers](#voice-command-handlers)
7. [Privacy and Security](#privacy-and-security)
8. [Performance Optimization](#performance-optimization)
9. [Configuration Management](#configuration-management)
10. [IPC Communication](#ipc-communication)

---

## Database Layer

### DatabaseConnection

**Location**: `src/main/database/DatabaseConnection.ts`

Core database connection manager handling SQLite operations.

#### Methods

##### `initialize(): Promise<void>`
- **Description**: Initializes database connection and creates tables
- **Returns**: Promise that resolves when initialization is complete
- **Throws**: Error if database initialization fails

##### `run(query: string, params?: any[]): Promise<{ changes: number; lastID: number }>`
- **Description**: Executes a SQL statement
- **Parameters**:
  - `query`: SQL query string
  - `params`: Optional query parameters
- **Returns**: Object with number of changes and last inserted ID
- **Example**:
```typescript
await db.run('INSERT INTO projects (name, path) VALUES (?, ?)', ['MyProject', '/path/to/project']);
```

##### `get<T>(query: string, params?: any[]): Promise<T | undefined>`
- **Description**: Executes query and returns first row
- **Parameters**:
  - `query`: SQL query string
  - `params`: Optional query parameters
- **Returns**: First row or undefined
- **Example**:
```typescript
const project = await db.get<Project>('SELECT * FROM projects WHERE id = ?', [1]);
```

##### `all<T>(query: string, params?: any[]): Promise<T[]>`
- **Description**: Executes query and returns all rows
- **Parameters**:
  - `query`: SQL query string
  - `params`: Optional query parameters
- **Returns**: Array of rows
- **Example**:
```typescript
const projects = await db.all<Project>('SELECT * FROM projects WHERE active = ?', [1]);
```

##### `close(): Promise<void>`
- **Description**: Closes database connection
- **Returns**: Promise that resolves when connection is closed

### Project Interface

**Location**: `src/types/Project.ts`

Core project data model.

```typescript
interface Project {
  id?: number;
  name: string;
  path: string;
  type: ProjectType;
  technologies: string[];
  size: number;
  fileCount: number;
  lastModified: string;
  lastScanned: string;
  metadata: ProjectMetadata;
  active: boolean;
}

interface ProjectMetadata {
  description?: string;
  version?: string;
  author?: string;
  license?: string;
  repository?: string;
  homepage?: string;
  documentation?: string;
  dependencies: DependencyInfo[];
  devDependencies: DependencyInfo[];
  scripts: Record<string, string>;
  configFiles: string[];
  buildTool?: string;
  framework?: string;
  language: string;
  testFramework?: string;
  lintingTools: string[];
  cicd?: string;
  deployment?: DeploymentInfo;
}
```

---

## File System Scanner

### FileSystemScanner

**Location**: `src/main/scanner/FileSystemScanner.ts`

Recursive directory scanner with real-time monitoring capabilities.

#### Methods

##### `scanDirectory(rootPath: string, options?: ScanOptions): Promise<ScanResult>`
- **Description**: Scans directory tree and identifies projects
- **Parameters**:
  - `rootPath`: Root directory to scan
  - `options`: Optional scan configuration
- **Returns**: Comprehensive scan results
- **Example**:
```typescript
const result = await scanner.scanDirectory('/home/user/projects', {
  maxDepth: 5,
  excludePatterns: ['node_modules', '.git']
});
```

##### `startWatching(path: string): void`
- **Description**: Starts real-time file system monitoring
- **Parameters**:
  - `path`: Directory path to monitor
- **Events**: Emits 'file-changed', 'file-added', 'file-removed'

##### `stopWatching(path: string): void`
- **Description**: Stops file system monitoring for path
- **Parameters**:
  - `path`: Directory path to stop monitoring

#### Events

- **`project-discovered`**: Emitted when new project is found
- **`file-changed`**: Emitted when monitored file changes
- **`scan-completed`**: Emitted when directory scan completes
- **`scan-error`**: Emitted when scan encounters error

#### ScanOptions Interface

```typescript
interface ScanOptions {
  maxDepth?: number;
  excludePatterns?: string[];
  includeHidden?: boolean;
  followSymlinks?: boolean;
  respectGitignore?: boolean;
  parallel?: boolean;
  maxConcurrency?: number;
}
```

### ProjectTypeDetector

**Location**: `src/main/scanner/ProjectTypeDetector.ts`

Detects project types based on files and structure.

#### Methods

##### `detectProjectType(projectPath: string): Promise<ProjectType>`
- **Description**: Analyzes directory to determine project type
- **Parameters**:
  - `projectPath`: Path to project directory
- **Returns**: Detected project type
- **Example**:
```typescript
const type = await detector.detectProjectType('/path/to/project');
// Returns: 'nodejs', 'python', 'java', 'web', etc.
```

##### `extractMetadata(projectPath: string, projectType: ProjectType): Promise<ProjectMetadata>`
- **Description**: Extracts detailed project metadata
- **Parameters**:
  - `projectPath`: Path to project directory
  - `projectType`: Previously detected project type
- **Returns**: Comprehensive project metadata

---

## Content Analyzer

### ContentAnalyzer

**Location**: `src/main/analyzer/ContentAnalyzer.ts`

Analyzes file contents and extracts structured information.

#### Methods

##### `analyzeFile(filePath: string): Promise<FileAnalysis>`
- **Description**: Analyzes individual file content
- **Parameters**:
  - `filePath`: Path to file to analyze
- **Returns**: Detailed file analysis
- **Example**:
```typescript
const analysis = await analyzer.analyzeFile('/path/to/package.json');
```

##### `analyzeProject(projectPath: string): Promise<ProjectAnalysis>`
- **Description**: Performs comprehensive project analysis
- **Parameters**:
  - `projectPath`: Path to project directory
- **Returns**: Complete project analysis including dependencies, structure, and insights

#### FileAnalysis Interface

```typescript
interface FileAnalysis {
  path: string;
  type: string;
  size: number;
  language?: string;
  encoding: string;
  lineCount: number;
  complexity?: number;
  dependencies: string[];
  exports: string[];
  imports: string[];
  functions: FunctionInfo[];
  classes: ClassInfo[];
  comments: CommentInfo[];
  todos: TodoInfo[];
  issues: CodeIssue[];
}
```

### DependencyParser

**Location**: `src/main/analyzer/DependencyParser.ts`

Parses dependencies from various package managers.

#### Methods

##### `parsePackageJson(filePath: string): Promise<DependencyInfo[]>`
- **Description**: Parses Node.js package.json dependencies
- **Parameters**:
  - `filePath`: Path to package.json file
- **Returns**: Array of dependency information

##### `parseRequirementsTxt(filePath: string): Promise<DependencyInfo[]>`
- **Description**: Parses Python requirements.txt dependencies
- **Parameters**:
  - `filePath`: Path to requirements.txt file
- **Returns**: Array of dependency information

##### `parseComposerJson(filePath: string): Promise<DependencyInfo[]>`
- **Description**: Parses PHP composer.json dependencies
- **Parameters**:
  - `filePath`: Path to composer.json file
- **Returns**: Array of dependency information

---

## Voice Processing Pipeline

### SpeechRecognitionService

**Location**: `src/main/voice/SpeechRecognitionService.ts`

Handles speech-to-text conversion with multiple providers.

#### Methods

##### `startListening(options?: ListeningOptions): Promise<void>`
- **Description**: Starts voice recognition session
- **Parameters**:
  - `options`: Optional listening configuration
- **Events**: Emits 'transcript', 'confidence', 'error'

##### `stopListening(): Promise<void>`
- **Description**: Stops active voice recognition session

##### `transcribeAudio(audioData: ArrayBuffer): Promise<string>`
- **Description**: Transcribes audio data to text
- **Parameters**:
  - `audioData`: Raw audio data buffer
- **Returns**: Transcribed text

#### ListeningOptions Interface

```typescript
interface ListeningOptions {
  language?: string;
  continuous?: boolean;
  interimResults?: boolean;
  maxAlternatives?: number;
  pushToTalk?: boolean;
  noiseReduction?: boolean;
  provider?: 'web-speech-api' | 'openai' | 'local';
}
```

### NaturalLanguageProcessor

**Location**: `src/main/voice/NaturalLanguageProcessor.ts`

Processes natural language for intent classification and entity extraction.

#### Methods

##### `processText(text: string): Promise<NLPResult>`
- **Description**: Analyzes text for intent and entities
- **Parameters**:
  - `text`: Input text to process
- **Returns**: NLP analysis result
- **Example**:
```typescript
const result = await nlp.processText("open the main project");
// result.intent: "open_project"
// result.entities: [{ type: "project_name", value: "main" }]
```

##### `classifyIntent(text: string): Promise<IntentClassification>`
- **Description**: Classifies user intent from text
- **Parameters**:
  - `text`: Input text
- **Returns**: Intent classification with confidence

##### `extractEntities(text: string): Promise<EntityExtraction[]>`
- **Description**: Extracts named entities from text
- **Parameters**:
  - `text`: Input text
- **Returns**: Array of extracted entities

#### NLPResult Interface

```typescript
interface NLPResult {
  intent: string;
  confidence: number;
  entities: EntityExtraction[];
  sentiment?: number;
  language: string;
  processedText: string;
  alternatives: IntentClassification[];
}

interface EntityExtraction {
  type: string;
  value: string;
  confidence: number;
  startIndex: number;
  endIndex: number;
}
```

---

## Context Analysis Engine

### ProjectMatcher

**Location**: `src/main/context/ProjectMatcher.ts`

Matches voice commands to relevant projects using semantic analysis.

#### Methods

##### `findRelevantProjects(query: string, intent: string): Promise<ProjectMatch[]>`
- **Description**: Finds projects matching query and intent
- **Parameters**:
  - `query`: User's voice command text
  - `intent`: Classified intent
- **Returns**: Array of matching projects with confidence scores
- **Example**:
```typescript
const matches = await matcher.findRelevantProjects("node project with express", "find_project");
```

##### `calculateRelevanceScore(project: Project, query: string): Promise<number>`
- **Description**: Calculates relevance score for project
- **Parameters**:
  - `project`: Project to score
  - `query`: Query text
- **Returns**: Relevance score (0-1)

#### ProjectMatch Interface

```typescript
interface ProjectMatch {
  project: Project;
  confidence: number;
  matchReasons: string[];
  relevanceFactors: RelevanceFactor[];
  semanticSimilarity: number;
  keywordMatches: string[];
}
```

### VectorSimilaritySearch

**Location**: `src/main/context/VectorSimilaritySearch.ts`

Performs semantic similarity search using vector embeddings.

#### Methods

##### `generateEmbedding(text: string): Promise<number[]>`
- **Description**: Generates vector embedding for text
- **Parameters**:
  - `text`: Input text
- **Returns**: Vector embedding array

##### `findSimilar(queryEmbedding: number[], threshold?: number): Promise<SimilarityMatch[]>`
- **Description**: Finds similar items based on embedding
- **Parameters**:
  - `queryEmbedding`: Query vector
  - `threshold`: Minimum similarity threshold
- **Returns**: Array of similar items with scores

---

## Voice Command Handlers

### ProjectNavigationHandler

**Location**: `src/main/handlers/ProjectNavigationHandler.ts`

Handles project navigation and discovery commands.

#### Methods

##### `handleOpenProject(entities: EntityExtraction[]): Promise<CommandResult>`
- **Description**: Opens specified project
- **Parameters**:
  - `entities`: Extracted entities from voice command
- **Returns**: Command execution result

##### `handleListProjects(filters?: ProjectFilter): Promise<CommandResult>`
- **Description**: Lists projects with optional filtering
- **Parameters**:
  - `filters`: Optional project filters
- **Returns**: List of projects matching filters

##### `handleFindProject(query: string): Promise<CommandResult>`
- **Description**: Searches for projects matching query
- **Parameters**:
  - `query`: Search query
- **Returns**: Matching projects

### FileOperationHandler

**Location**: `src/main/handlers/FileOperationHandler.ts`

Handles file-related voice commands.

#### Methods

##### `handleFindFiles(criteria: FileCriteria): Promise<CommandResult>`
- **Description**: Finds files matching criteria
- **Parameters**:
  - `criteria`: File search criteria
- **Returns**: Matching files

##### `handleShowChanges(projectPath: string, timeframe?: string): Promise<CommandResult>`
- **Description**: Shows recent file changes
- **Parameters**:
  - `projectPath`: Project to analyze
  - `timeframe`: Time period for changes
- **Returns**: List of recent changes

---

## Privacy and Security

### VoiceDataPrivacyManager

**Location**: `src/main/privacy/VoiceDataPrivacyManager.ts`

Manages user consent and voice data privacy controls.

#### Methods

##### `requestConsent(scope: ConsentScope, purpose: string): Promise<boolean>`
- **Description**: Requests user consent for data processing
- **Parameters**:
  - `scope`: Type of consent required
  - `purpose`: Purpose description
- **Returns**: Whether consent was granted

##### `hasConsent(scope: ConsentScope): boolean`
- **Description**: Checks if user has granted consent
- **Parameters**:
  - `scope`: Consent scope to check
- **Returns**: True if consent granted

##### `updateSettings(newSettings: Partial<VoicePrivacySettings>): Promise<void>`
- **Description**: Updates privacy settings
- **Parameters**:
  - `newSettings`: Settings to update
- **Returns**: Promise resolving when settings are saved

##### `exportUserData(userId?: string): Promise<UserDataExport>`
- **Description**: Exports user's voice data for GDPR compliance
- **Parameters**:
  - `userId`: Optional user identifier
- **Returns**: Exported user data

##### `deleteUserData(userId?: string): Promise<void>`
- **Description**: Deletes all user voice data
- **Parameters**:
  - `userId`: Optional user identifier
- **Returns**: Promise resolving when data is deleted

#### VoicePrivacySettings Interface

```typescript
interface VoicePrivacySettings {
  dataRetentionDays: number;
  localProcessingOnly: boolean;
  enableCloudProcessing: boolean;
  enableRecordingStorage: boolean;
  enableTranscriptStorage: boolean;
  enableAnalyticsStorage: boolean;
  autoDeleteOldRecordings: boolean;
  encryptStoredData: boolean;
  requireExplicitConsent: boolean;
  allowDataExport: boolean;
  allowDataDeletion: boolean;
  consentVersion: string;
}
```

### LocalVoiceProcessingService

**Location**: `src/main/privacy/LocalVoiceProcessingService.ts`

Provides privacy-focused local voice processing.

#### Methods

##### `processVoiceInput(audioData: ArrayBuffer, options: ProcessingOptions): Promise<VoiceProcessingResult>`
- **Description**: Processes voice input with privacy controls
- **Parameters**:
  - `audioData`: Audio data to process
  - `options`: Processing options
- **Returns**: Processing result with privacy compliance info

##### `getProcessingLocation(): ProcessingLocation`
- **Description**: Determines where processing should occur based on privacy settings
- **Returns**: 'local', 'cloud', or 'hybrid'

---

## Performance Optimization

### MemoryManager

**Location**: `src/main/performance/MemoryManager.ts`

Manages application memory usage and optimization.

#### Methods

##### `optimizeMemory(): Promise<MemoryOptimizationResult>`
- **Description**: Performs memory optimization
- **Returns**: Optimization results including memory freed

##### `monitorMemoryUsage(): MemoryUsageInfo`
- **Description**: Gets current memory usage information
- **Returns**: Memory usage statistics

##### `detectMemoryLeaks(): Promise<MemoryLeak[]>`
- **Description**: Detects potential memory leaks
- **Returns**: Array of detected memory leaks

### BackgroundProcessingManager

**Location**: `src/main/performance/BackgroundProcessingManager.ts`

Manages background tasks and worker threads.

#### Methods

##### `submitTask(task: BackgroundTask): Promise<string>`
- **Description**: Submits task for background processing
- **Parameters**:
  - `task`: Task to process
- **Returns**: Task ID for tracking

##### `getTaskStatus(taskId: string): TaskStatus`
- **Description**: Gets status of background task
- **Parameters**:
  - `taskId`: Task identifier
- **Returns**: Current task status

##### `scaleWorkers(targetCount: number): Promise<void>`
- **Description**: Scales worker pool to target size
- **Parameters**:
  - `targetCount`: Desired number of workers
- **Returns**: Promise resolving when scaling is complete

### DatabaseQueryOptimizer

**Location**: `src/main/performance/DatabaseQueryOptimizer.ts`

Optimizes database queries and suggests improvements.

#### Methods

##### `analyzeQuery(query: string, params: any[]): Promise<QueryMetrics>`
- **Description**: Analyzes query performance
- **Parameters**:
  - `query`: SQL query to analyze
  - `params`: Query parameters
- **Returns**: Performance metrics and suggestions

##### `getOptimizedQuery(originalQuery: string): Promise<OptimizedQuery>`
- **Description**: Returns optimized version of query
- **Parameters**:
  - `originalQuery`: Original SQL query
- **Returns**: Optimized query with improvements

---

## Configuration Management

### ConfigurationManager

**Location**: `src/main/config/ConfigurationManager.ts`

Manages application configuration and settings.

#### Methods

##### `loadConfig(): Promise<AppConfiguration>`
- **Description**: Loads application configuration
- **Returns**: Current configuration

##### `updateConfig(updates: Partial<AppConfiguration>): Promise<void>`
- **Description**: Updates configuration settings
- **Parameters**:
  - `updates`: Configuration updates
- **Returns**: Promise resolving when config is saved

##### `resetToDefaults(): Promise<void>`
- **Description**: Resets configuration to default values
- **Returns**: Promise resolving when reset is complete

#### AppConfiguration Interface

```typescript
interface AppConfiguration {
  scanner: ScannerConfig;
  voice: VoiceConfig;
  privacy: PrivacyConfig;
  performance: PerformanceConfig;
  ui: UIConfig;
}

interface ScannerConfig {
  rootDirectories: string[];
  excludePatterns: string[];
  maxDepth: number;
  autoScan: boolean;
  scanInterval: number;
  respectGitignore: boolean;
}

interface VoiceConfig {
  provider: 'web-speech-api' | 'openai' | 'local';
  language: string;
  pushToTalk: boolean;
  hotkey: string;
  sensitivity: number;
  noiseReduction: boolean;
}
```

---

## IPC Communication

### IPCChannels

**Location**: `src/shared/ipc/IPCChannels.ts`

Defines IPC channels for main-renderer communication.

#### Main Process Channels

```typescript
// Project operations
'project:scan-directory'
'project:get-all'
'project:get-by-id'
'project:update'
'project:delete'

// Voice operations
'voice:start-listening'
'voice:stop-listening'
'voice:process-command'
'voice:get-settings'
'voice:update-settings'

// File operations
'file:analyze'
'file:search'
'file:get-content'
'file:watch'
'file:unwatch'

// Configuration
'config:get'
'config:update'
'config:reset'

// Privacy
'privacy:get-settings'
'privacy:update-settings'
'privacy:request-consent'
'privacy:export-data'
'privacy:delete-data'
```

#### Renderer Process Channels

```typescript
// Event notifications
'project:discovered'
'project:updated'
'voice:transcript'
'voice:command-result'
'file:changed'
'scan:progress'
'scan:completed'
```

### IPCHandler

**Location**: `src/main/ipc/IPCHandler.ts`

Handles IPC communication between main and renderer processes.

#### Methods

##### `registerHandlers(): void`
- **Description**: Registers all IPC event handlers
- **Called during**: Application initialization

##### `handleProjectOperation(channel: string, data: any): Promise<any>`
- **Description**: Handles project-related IPC calls
- **Parameters**:
  - `channel`: IPC channel name
  - `data`: Request data
- **Returns**: Operation result

---

## Error Handling

All API methods follow consistent error handling patterns:

### Error Types

```typescript
interface APIError {
  code: string;
  message: string;
  details?: any;
  timestamp: string;
}

// Common error codes
enum ErrorCodes {
  DATABASE_ERROR = 'DB_ERROR',
  FILE_NOT_FOUND = 'FILE_NOT_FOUND',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  VOICE_PROCESSING_ERROR = 'VOICE_ERROR',
  CONFIGURATION_ERROR = 'CONFIG_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR'
}
```

### Error Handling Example

```typescript
try {
  const result = await projectScanner.scanDirectory('/path/to/projects');
  return result;
} catch (error) {
  if (error.code === ErrorCodes.PERMISSION_DENIED) {
    // Handle permission error
    throw new APIError({
      code: 'SCAN_PERMISSION_ERROR',
      message: 'Insufficient permissions to scan directory',
      details: { path: '/path/to/projects' },
      timestamp: new Date().toISOString()
    });
  }
  // Re-throw other errors
  throw error;
}
```

---

## Events and Callbacks

### Event System

All major components extend EventEmitter and emit standardized events.

#### Common Event Patterns

```typescript
// Progress events
component.on('progress', (progress: ProgressInfo) => {
  // progress.current, progress.total, progress.message
});

// Completion events
component.on('completed', (result: any) => {
  // Operation completed successfully
});

// Error events
component.on('error', (error: APIError) => {
  // Handle component error
});

// State change events
component.on('state-changed', (oldState: any, newState: any) => {
  // Component state changed
});
```

---

## Rate Limiting and Quotas

### API Rate Limits

Some operations have built-in rate limiting:

- Voice API calls: 60 requests per minute
- File system operations: 1000 operations per minute
- Database queries: No limit (handled by connection pooling)
- External API calls (OpenAI): Based on provider limits

### Configuration

```typescript
interface RateLimitConfig {
  voiceAPI: {
    requestsPerMinute: number;
    burstLimit: number;
  };
  fileOperations: {
    operationsPerMinute: number;
    maxConcurrent: number;
  };
}
```

---

## Performance Considerations

### Optimization Guidelines

1. **Database Queries**: Use prepared statements and avoid N+1 queries
2. **File Operations**: Batch operations when possible
3. **Memory Usage**: Clean up event listeners and close resources
4. **Background Processing**: Use worker threads for CPU-intensive tasks
5. **Caching**: Implement appropriate caching strategies

### Monitoring

All components provide performance metrics:

```typescript
interface PerformanceMetrics {
  responseTime: number;
  memoryUsage: number;
  cpuUsage: number;
  errorRate: number;
  throughput: number;
}
```

---

## Version Compatibility

### API Versioning

The API follows semantic versioning (semver):

- **Major versions**: Breaking changes
- **Minor versions**: New features, backward compatible
- **Patch versions**: Bug fixes, backward compatible

### Compatibility Matrix

| API Version | Electron Version | Node.js Version |
|-------------|------------------|-----------------|
| 1.0.x       | 22.x            | 18.x            |
| 1.1.x       | 22.x            | 18.x            |
| 2.0.x       | 23.x            | 20.x            |

---

This documentation covers all major components and interfaces in the Project Inventory Voice App. For implementation details and examples, refer to the individual component files and unit tests.