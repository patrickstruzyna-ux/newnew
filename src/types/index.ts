// Core data models for the Project Inventory Voice App

export interface Project {
  id: string;
  name: string;
  path: string;
  type: ProjectType;
  technologies: string[];
  dependencies: Dependency[];
  lastScanned: Date;
  lastModified: Date;
  fileCount: number;
  totalSize: number;
  status: ProjectStatus;
  metadata: Record<string, any>;
  description?: string;
  version?: string;
  repository?: RepositoryInfo;
}

export interface ProjectFile {
  id: string;
  projectId: string;
  relativePath: string;
  fullPath: string;
  type: FileType;
  language?: string;
  size: number;
  lastModified: Date;
  contentHash: string;
  extractedContent?: string;
  isDirectory: boolean;
  isExecutable: boolean;
  permissions?: string;
}

export interface Dependency {
  id: string;
  projectId: string;
  name: string;
  version: string;
  type: DependencyType;
  isDev: boolean;
  source: string; // package.json, requirements.txt, etc.
  description?: string;
  license?: string;
  isOutdated?: boolean;
  latestVersion?: string;
}

export interface VoiceInteraction {
  id: string;
  timestamp: Date;
  transcript: string;
  intent: CommandIntent;
  entities: Entity[];
  matchedProjects: Project[];
  confidence: number;
  response: string;
  actionTaken?: string;
  duration?: number;
  success: boolean;
}

export interface Entity {
  type: EntityType;
  value: string;
  confidence: number;
  startIndex: number;
  endIndex: number;
}

export interface RepositoryInfo {
  type: 'git' | 'svn' | 'mercurial';
  url?: string;
  branch?: string;
  lastCommit?: string;
  isDirty?: boolean;
}

// Enums and type definitions

export enum ProjectType {
  JAVASCRIPT = 'javascript',
  TYPESCRIPT = 'typescript',
  REACT = 'react',
  ANGULAR = 'angular',
  VUE = 'vue',
  NODE = 'node',
  PYTHON = 'python',
  JAVA = 'java',
  CSHARP = 'csharp',
  CPP = 'cpp',
  GO = 'go',
  RUST = 'rust',
  PHP = 'php',
  RUBY = 'ruby',
  SWIFT = 'swift',
  KOTLIN = 'kotlin',
  ANDROID = 'android',
  IOS = 'ios',
  WEB = 'web',
  MOBILE = 'mobile',
  DESKTOP = 'desktop',
  API = 'api',
  DATABASE = 'database',
  DOCUMENTATION = 'documentation',
  OTHER = 'other'
}

export enum ApplicationStatus {
  INITIALIZING = 'initializing',
  STARTING = 'starting',
  READY = 'ready',
  SCANNING = 'scanning',
  ANALYZING = 'analyzing',
  PROCESSING_VOICE = 'processing_voice',
  ERROR = 'error',
  SHUTTING_DOWN = 'shutting_down'
}

export enum ProjectStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
  IN_DEVELOPMENT = 'in_development',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  ERROR = 'error'
}

export enum FileType {
  SOURCE_CODE = 'source_code',
  CONFIGURATION = 'configuration',
  DOCUMENTATION = 'documentation',
  ASSET = 'asset',
  BUILD = 'build',
  TEST = 'test',
  DEPENDENCY = 'dependency',
  SCRIPT = 'script',
  DATA = 'data',
  BINARY = 'binary',
  ARCHIVE = 'archive',
  OTHER = 'other'
}

export enum DependencyType {
  PRODUCTION = 'production',
  DEVELOPMENT = 'development',
  PEER = 'peer',
  OPTIONAL = 'optional',
  BUNDLED = 'bundled'
}

export enum CommandIntent {
  OPEN_PROJECT = 'open_project',
  SHOW_PROJECT = 'show_project',
  FIND_PROJECTS = 'find_projects',
  FIND_FILES = 'find_files',
  SHOW_DEPENDENCIES = 'show_dependencies',
  ANALYZE_PROJECT = 'analyze_project',
  SHOW_TECHNOLOGIES = 'show_technologies',
  PROJECT_STATUS = 'project_status',
  SCAN_PROJECTS = 'scan_projects',
  UPDATE_INVENTORY = 'update_inventory',
  CHECK_DEPENDENCIES = 'check_dependencies',
  COMPARE_PROJECTS = 'compare_projects',
  SHOW_RECENT = 'show_recent',
  SEARCH = 'search',
  HELP = 'help',
  UNKNOWN = 'unknown'
}

export enum EntityType {
  PROJECT_NAME = 'project_name',
  TECHNOLOGY = 'technology',
  FILE_NAME = 'file_name',
  FILE_TYPE = 'file_type',
  DEPENDENCY_NAME = 'dependency_name',
  TIME_REFERENCE = 'time_reference',
  STATUS = 'status',
  ACTION = 'action'
}

// Configuration interfaces

export interface AppConfig {
  scanDirectories: string[];
  excludePatterns: string[];
  voiceSettings: VoiceSettings;
  analysisDepth: AnalysisDepth;
  updateInterval: UpdateInterval;
  maxProjectSize: string;
  databasePath?: string;
  theme: 'light' | 'dark' | 'auto';
  language: string;
}

export interface VoiceSettings {
  provider: VoiceProvider;
  language: string;
  pushToTalk: boolean;
  noiseReduction: boolean;
  continuousListening: boolean;
  confidenceThreshold: number;
  autoExecuteCommands: boolean;
  voiceResponseEnabled: boolean;
}

export enum VoiceProvider {
  LOCAL = 'local',
  OPENAI = 'openai',
  GOOGLE = 'google',
  AZURE = 'azure'
}

export enum AnalysisDepth {
  BASIC = 'basic',
  DETAILED = 'detailed',
  COMPREHENSIVE = 'comprehensive'
}

export enum UpdateInterval {
  REALTIME = 'realtime',
  HOURLY = 'hourly',
  DAILY = 'daily',
  MANUAL = 'manual'
}

// Scanner and analysis interfaces

export interface ScanProgress {
  currentPath: string;
  totalFiles: number;
  processedFiles: number;
  foundProjects: number;
  errors: string[];
  startTime: Date;
  estimatedTimeRemaining?: number;
}

export interface ScanResult {
  projectsFound: number;
  filesProcessed: number;
  totalSize: number;
  duration: number;
  errors: string[];
  warnings: string[];
}

export interface ProjectAnalysis {
  structure: FileStructure;
  technologies: TechnologyInfo[];
  dependencies: DependencyAnalysis;
  metrics: ProjectMetrics;
  issues: ProjectIssue[];
  recommendations: string[];
}

export interface FileStructure {
  directories: DirectoryInfo[];
  filesByType: Record<FileType, number>;
  largestFiles: ProjectFile[];
  duplicateFiles: ProjectFile[];
}

export interface DirectoryInfo {
  path: string;
  fileCount: number;
  size: number;
  depth: number;
}

export interface TechnologyInfo {
  name: string;
  version?: string;
  confidence: number;
  files: string[];
  usage: 'primary' | 'secondary' | 'minimal';
}

export interface DependencyAnalysis {
  total: number;
  outdated: number;
  vulnerable: number;
  licenses: Record<string, number>;
  graph: DependencyNode[];
}

export interface DependencyNode {
  name: string;
  version: string;
  dependencies: string[];
  dependents: string[];
  level: number;
}

export interface ProjectMetrics {
  linesOfCode: number;
  codeComplexity: number;
  testCoverage?: number;
  maintainabilityIndex: number;
  technicalDebt: number;
  lastActivity: Date;
}

export interface ProjectIssue {
  type: IssueType;
  severity: IssueSeverity;
  message: string;
  file?: string;
  line?: number;
  rule?: string;
}

export enum IssueType {
  SECURITY = 'security',
  PERFORMANCE = 'performance',
  MAINTAINABILITY = 'maintainability',
  COMPATIBILITY = 'compatibility',
  STYLE = 'style',
  BUG = 'bug'
}

export enum IssueSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info'
}

// Voice processing interfaces

export interface VoiceCommand {
  transcript: string;
  confidence: number;
  timestamp: Date;
  processed: boolean;
}

export interface VoiceResponse {
  text: string;
  action?: VoiceAction;
  data?: any;
  confidence: number;
  executionTime: number;
}

export interface VoiceAction {
  type: string;
  target?: string;
  parameters?: Record<string, any>;
}

// Search and filtering interfaces

export interface SearchQuery {
  text: string;
  filters: SearchFilter[];
  sortBy?: SortOption;
  sortOrder?: 'asc' | 'desc';
  limit?: number;
}

export interface SearchFilter {
  field: string;
  operator: FilterOperator;
  value: any;
}

export enum FilterOperator {
  EQUALS = 'equals',
  CONTAINS = 'contains',
  STARTS_WITH = 'starts_with',
  ENDS_WITH = 'ends_with',
  GREATER_THAN = 'greater_than',
  LESS_THAN = 'less_than',
  IN = 'in',
  NOT_IN = 'not_in'
}

export interface SortOption {
  field: string;
  label: string;
}

export interface SearchResult<T> {
  items: T[];
  total: number;
  hasMore: boolean;
  took: number;
}

// Event system interfaces

export interface AppEvent {
  type: string;
  payload?: any;
  timestamp: Date;
  source: string;
}

export interface EventHandler<T = any> {
  (event: AppEvent & { payload: T }): void | Promise<void>;
}

// Database interfaces

export interface DatabaseSchema {
  version: number;
  tables: TableDefinition[];
  indexes: IndexDefinition[];
}

export interface TableDefinition {
  name: string;
  columns: ColumnDefinition[];
  constraints?: string[];
}

export interface ColumnDefinition {
  name: string;
  type: string;
  nullable?: boolean;
  defaultValue?: any;
  primaryKey?: boolean;
  unique?: boolean;
}

export interface IndexDefinition {
  name: string;
  table: string;
  columns: string[];
  unique?: boolean;
}

// Error handling interfaces

export interface AppError {
  code: string;
  message: string;
  details?: any;
  timestamp: Date;
  source: string;
  stack?: string;
}

export enum ErrorCode {
  INITIALIZATION_FAILED = 'INITIALIZATION_FAILED',
  DATABASE_ERROR = 'DATABASE_ERROR',
  FILE_SYSTEM_ERROR = 'FILE_SYSTEM_ERROR',
  VOICE_PROCESSING_ERROR = 'VOICE_PROCESSING_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  CONFIGURATION_ERROR = 'CONFIGURATION_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  NOT_FOUND = 'NOT_FOUND',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}