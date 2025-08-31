import { EventEmitter } from 'events';
import { app, BrowserWindow, ipcMain, Menu, dialog } from 'electron';
import * as path from 'path';
import * as os from 'os';

// Core Components
import { DatabaseManager } from '../database/DatabaseManager';
import { FileScanner } from '../scanner/FileScanner';
import { LanguageDetector } from '../analyzer/LanguageDetector';
import { DependencyParser } from '../analyzer/DependencyParser';
import { DocumentationParser } from '../analyzer/DocumentationParser';
import { ConfigurationAnalyzer } from '../analyzer/ConfigurationAnalyzer';

// Voice Processing
import { SpeechRecognitionService, SpeechRecognitionOptions } from '../voice/SpeechRecognitionService';
import { SpeechToTextProcessor } from '../voice/SpeechToTextProcessor';
import { NaturalLanguageProcessor } from '../voice/NaturalLanguageProcessor';
import { OpenAIService } from '../voice/OpenAIService';

// Context Analysis
import { ProjectMatcher } from '../context/ProjectMatcher';
import { ConfidenceScorer } from '../context/ConfidenceScorer';
import { VectorSimilaritySearch } from '../context/VectorSimilaritySearch';
import { UserInteractionAnalyzer } from '../context/UserInteractionAnalyzer';

// Command Handlers
import { ProjectNavigationHandler } from '../commands/ProjectNavigationHandler';
import { FileOperationHandler } from '../commands/FileOperationHandler';
import { ProjectAnalysisHandler } from '../commands/ProjectAnalysisHandler';
import { MaintenanceCommandHandler } from '../commands/MaintenanceCommandHandler';

// Configuration
import { ConfigurationManager } from '../config/ConfigurationManager';
import { ScanDirectoryConfiguration } from '../config/ScanDirectoryConfiguration';
import { VoiceSettingsConfiguration } from '../config/VoiceSettingsConfiguration';
import { ExclusionPatternManager } from '../config/ExclusionPatternManager';

import { Project, VoiceInteraction, ApplicationStatus } from '../../types';

export interface ApplicationState {
  isInitialized: boolean;
  isReady: boolean;
  status: ApplicationStatus;
  lastError?: Error;
  statistics: ApplicationStatistics;
  activeOperations: ActiveOperation[];
}

export interface ApplicationStatistics {
  totalProjects: number;
  totalFiles: number;
  totalVoiceInteractions: number;
  lastScanTime?: Date;
  uptime: number;
  memoryUsage: NodeJS.MemoryUsage;
}

export interface ActiveOperation {
  id: string;
  type: 'scan' | 'voice_processing' | 'analysis' | 'maintenance';
  status: 'running' | 'paused' | 'completed' | 'failed';
  progress: number;
  startTime: Date;
  description: string;
}

export interface VoiceCommand {
  id: string;
  transcript: string;
  confidence: number;
  timestamp: Date;
  processingTime: number;
  result?: any;
  error?: string;
}

export class ApplicationController extends EventEmitter {
  private state: ApplicationState;
  private mainWindow: BrowserWindow | null = null;
  private isShuttingDown = false;

  // Core Components
  private databaseManager: DatabaseManager;
  private fileScanner: FileScanner;
  private languageDetector: LanguageDetector;
  private dependencyParser: DependencyParser;
  private documentationParser: DocumentationParser;
  private configurationAnalyzer: ConfigurationAnalyzer;

  // Voice Processing
  private speechRecognition: SpeechRecognitionService;
  private speechToText: SpeechToTextProcessor;
  private nlpProcessor: NaturalLanguageProcessor;
  private openAIService: OpenAIService;

  // Context Analysis
  private projectMatcher: ProjectMatcher;
  private confidenceScorer: ConfidenceScorer;
  private vectorSearch: VectorSimilaritySearch;
  private interactionAnalyzer: UserInteractionAnalyzer;

  // Command Handlers
  private projectNavHandler: ProjectNavigationHandler;
  private fileOpHandler: FileOperationHandler;
  private projectAnalysisHandler: ProjectAnalysisHandler;
  private maintenanceHandler: MaintenanceCommandHandler;

  // Configuration
  private configManager: ConfigurationManager;
  private scanConfig: ScanDirectoryConfiguration;
  private voiceConfig: VoiceSettingsConfiguration;
  private exclusionManager: ExclusionPatternManager;

  constructor() {
    super();
    
    this.state = {
      isInitialized: false,
      isReady: false,
      status: ApplicationStatus.STARTING,
      statistics: {
        totalProjects: 0,
        totalFiles: 0,
        totalVoiceInteractions: 0,
        uptime: 0,
        memoryUsage: process.memoryUsage()
      },
      activeOperations: []
    };

    this.initializeComponents();
  }

  /**
   * Initialize all application components
   */
  private initializeComponents(): void {
    try {
      // Configuration first
      this.configManager = new ConfigurationManager();
      this.scanConfig = new ScanDirectoryConfiguration();
      this.voiceConfig = new VoiceSettingsConfiguration();
      this.exclusionManager = new ExclusionPatternManager();

      // Core components
      this.databaseManager = new DatabaseManager();
      this.fileScanner = new FileScanner(this.exclusionManager);
      this.languageDetector = new LanguageDetector();
      this.dependencyParser = new DependencyParser();
      this.documentationParser = new DocumentationParser();
      this.configurationAnalyzer = new ConfigurationAnalyzer();

      // Voice processing
      this.speechRecognition = new SpeechRecognitionService();
      this.speechToText = new SpeechToTextProcessor();
      this.nlpProcessor = new NaturalLanguageProcessor();
      this.openAIService = new OpenAIService();

      // Context analysis
      this.projectMatcher = new ProjectMatcher();
      this.confidenceScorer = new ConfidenceScorer();
      this.vectorSearch = new VectorSimilaritySearch();
      this.interactionAnalyzer = new UserInteractionAnalyzer();

      // Command handlers
      this.projectNavHandler = new ProjectNavigationHandler();
      this.fileOpHandler = new FileOperationHandler();
      this.projectAnalysisHandler = new ProjectAnalysisHandler();
      this.maintenanceHandler = new MaintenanceCommandHandler();

      this.setupEventHandlers();
      this.state.isInitialized = true;
      
      this.emit('initialized');
    } catch (error) {
      this.state.lastError = error as Error;
      this.state.status = ApplicationStatus.ERROR;
      this.emit('error', error);
    }
  }

  /**
   * Start the application
   */
  async start(): Promise<void> {
    try {
      this.state.status = ApplicationStatus.STARTING;
      this.emit('statusChanged', this.state.status);

      // Initialize database
      await this.databaseManager.initialize();
      
      // Load configurations
      await this.loadConfigurations();
      
      // Initialize voice processing
      await this.initializeVoiceProcessing();
      
      // Start file scanning if configured
      await this.startInitialScan();
      
      // Setup IPC handlers
      this.setupIpcHandlers();
      
      // Create main window
      await this.createMainWindow();
      
      this.state.isReady = true;
      this.state.status = ApplicationStatus.READY;
      
      this.emit('ready');
      this.emit('statusChanged', this.state.status);
      
      // Start periodic tasks
      this.startPeriodicTasks();
      
    } catch (error) {
      this.state.lastError = error as Error;
      this.state.status = ApplicationStatus.ERROR;
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Stop the application
   */
  async stop(): Promise<void> {
    if (this.isShuttingDown) return;
    
    this.isShuttingDown = true;
    this.state.status = ApplicationStatus.STOPPING;
    this.emit('statusChanged', this.state.status);

    try {
      // Stop voice recognition
      if (this.speechRecognition) {
        await this.speechRecognition.stopListening();
      }

      // Stop file scanning
      if (this.fileScanner) {
        this.fileScanner.stopWatching();
      }

      // Close database
      if (this.databaseManager) {
        await this.databaseManager.close();
      }

      // Close main window
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.close();
      }

      this.state.status = ApplicationStatus.STOPPED;
      this.emit('stopped');
      this.emit('statusChanged', this.state.status);

    } catch (error) {
      this.state.lastError = error as Error;
      this.emit('error', error);
    }
  }

  /**
   * Process voice command
   */
  async processVoiceCommand(transcript: string): Promise<VoiceCommand> {
    const command: VoiceCommand = {
      id: this.generateId(),
      transcript,
      confidence: 0,
      timestamp: new Date(),
      processingTime: 0
    };

    const startTime = Date.now();

    try {
      // Process with NLP
      const nlpResult = await this.nlpProcessor.processText(transcript);
      command.confidence = nlpResult.confidence;

      if (!nlpResult.intent) {
        command.error = 'No intent detected';
        return command;
      }

      // Find matching projects
      const projectMatches = await this.projectMatcher.findMatches(
        nlpResult.entities,
        nlpResult.intent
      );

      // Calculate confidence score
      const confidenceScore = await this.confidenceScorer.calculateScore(
        nlpResult,
        projectMatches,
        this.state.statistics
      );

      // Route to appropriate handler
      let result;
      switch (nlpResult.intent.category) {
        case 'project_navigation':
          result = await this.projectNavHandler.handleCommand(
            nlpResult.intent,
            nlpResult.entities,
            projectMatches,
            confidenceScore,
            nlpResult
          );
          break;

        case 'file_operations':
          result = await this.fileOpHandler.handleCommand(
            nlpResult.intent,
            nlpResult.entities,
            projectMatches,
            confidenceScore,
            nlpResult
          );
          break;

        case 'project_analysis':
          result = await this.projectAnalysisHandler.handleCommand(
            nlpResult.intent,
            nlpResult.entities,
            projectMatches,
            confidenceScore,
            nlpResult
          );
          break;

        case 'maintenance':
          result = await this.maintenanceHandler.handleCommand(
            nlpResult.intent,
            nlpResult.entities,
            projectMatches,
            confidenceScore,
            nlpResult
          );
          break;

        default:
          result = {
            success: false,
            message: `Unknown command category: ${nlpResult.intent.category}`,
            actionTaken: 'unknown_category'
          };
      }

      command.result = result;
      command.processingTime = Date.now() - startTime;

      // Record interaction
      await this.recordVoiceInteraction(command, nlpResult);

      // Update statistics
      this.state.statistics.totalVoiceInteractions++;

      this.emit('voiceCommandProcessed', command);
      return command;

    } catch (error) {
      command.error = error.message;
      command.processingTime = Date.now() - startTime;
      this.emit('voiceCommandError', command, error);
      return command;
    }
  }

  /**
   * Get application status
   */
  getStatus(): ApplicationState {
    this.state.statistics.uptime = Date.now() - (app.getAppMetrics()[0]?.creationTime || Date.now());
    this.state.statistics.memoryUsage = process.memoryUsage();
    return { ...this.state };
  }

  /**
   * Get projects
   */
  async getProjects(): Promise<Project[]> {
    return this.databaseManager.getProjects();
  }

  /**
   * Scan for projects
   */
  async scanProjects(): Promise<void> {
    const operation: ActiveOperation = {
      id: this.generateId(),
      type: 'scan',
      status: 'running',
      progress: 0,
      startTime: new Date(),
      description: 'Scanning for projects'
    };

    this.state.activeOperations.push(operation);
    this.emit('operationStarted', operation);

    try {
      const directories = this.scanConfig.getEnabledDirectories();
      
      for (let i = 0; i < directories.length; i++) {
        const dir = directories[i];
        operation.progress = (i / directories.length) * 100;
        operation.description = `Scanning ${dir.path}`;
        this.emit('operationProgress', operation);

        const projects = await this.fileScanner.scanDirectory(dir.path);
        
        for (const project of projects) {
          await this.databaseManager.saveProject(project);
          this.state.statistics.totalProjects++;
        }
      }

      operation.status = 'completed';
      operation.progress = 100;
      this.emit('operationCompleted', operation);
      
    } catch (error) {
      operation.status = 'failed';
      this.emit('operationFailed', operation, error);
      throw error;
    } finally {
      this.state.activeOperations = this.state.activeOperations.filter(op => op.id !== operation.id);
    }
  }

  // Private helper methods
  private async loadConfigurations(): Promise<void> {
    // Configuration is loaded automatically in constructors
    // Here we can override with user preferences
  }

  private async initializeVoiceProcessing(): Promise<void> {
    const voiceConfig = this.voiceConfig.getConfiguration();
    
    const options: Partial<SpeechRecognitionOptions> = {
      language: voiceConfig.recognition.language,
      continuous: voiceConfig.recognition.continuous,
      interimResults: voiceConfig.recognition.interimResults,
      maxAlternatives: voiceConfig.recognition.maxAlternatives,
      confidenceThreshold: voiceConfig.recognition.confidenceThreshold
    };

    this.speechRecognition.updateOptions(options);
  }

  private async startInitialScan(): Promise<void> {
    const config = await this.configManager.getConfiguration();
    if (config.scanOnStartup) {
      // Start scan in background
      setImmediate(() => this.scanProjects().catch(console.error));
    }
  }

  private async createMainWindow(): Promise<void> {
    this.mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, '../preload/preload.js')
      },
      title: 'Project Inventory Voice App',
      icon: path.join(__dirname, '../../assets/icon.png')
    });

    const isDev = process.env.NODE_ENV === 'development';
    if (isDev) {
      await this.mainWindow.loadURL('http://localhost:3000');
      this.mainWindow.webContents.openDevTools();
    } else {
      await this.mainWindow.loadFile(path.join(__dirname, '../../renderer/index.html'));
    }

    this.mainWindow.on('closed', () => {
      this.mainWindow = null;
    });
  }

  private setupEventHandlers(): void {
    // Setup event handlers for all components
    this.fileScanner.on('projectFound', (project: Project) => {
      this.emit('projectFound', project);
    });

    this.speechRecognition.on('result', (results) => {
      if (results.length > 0 && results[0].isFinal) {
        this.processVoiceCommand(results[0].transcript);
      }
    });

    this.speechRecognition.on('error', (error) => {
      this.emit('voiceError', error);
    });
  }

  private setupIpcHandlers(): void {
    // IPC handlers will be implemented in the next task
    ipcMain.handle('app:getStatus', () => this.getStatus());
    ipcMain.handle('app:getProjects', () => this.getProjects());
    ipcMain.handle('app:scanProjects', () => this.scanProjects());
    ipcMain.handle('voice:startListening', () => this.speechRecognition.startListening());
    ipcMain.handle('voice:stopListening', () => this.speechRecognition.stopListening());
  }

  private startPeriodicTasks(): void {
    // Update statistics every 30 seconds
    setInterval(() => {
      this.updateStatistics();
    }, 30000);

    // Cleanup old interactions every hour
    setInterval(() => {
      this.cleanupOldData();
    }, 3600000);
  }

  private async updateStatistics(): Promise<void> {
    try {
      this.state.statistics.totalProjects = await this.databaseManager.getProjectCount();
      this.state.statistics.totalFiles = await this.databaseManager.getFileCount();
      this.state.statistics.totalVoiceInteractions = await this.databaseManager.getVoiceInteractionCount();
    } catch (error) {
      console.error('Failed to update statistics:', error);
    }
  }

  private async cleanupOldData(): Promise<void> {
    try {
      const retentionDays = 30;
      const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
      await this.databaseManager.cleanupOldInteractions(cutoffDate);
    } catch (error) {
      console.error('Failed to cleanup old data:', error);
    }
  }

  private async recordVoiceInteraction(command: VoiceCommand, nlpResult: any): Promise<void> {
    try {
      const interaction: Partial<VoiceInteraction> = {
        transcript: command.transcript,
        confidence: command.confidence,
        intent: nlpResult.intent?.name,
        entities: JSON.stringify(nlpResult.entities),
        response: JSON.stringify(command.result),
        processingTime: command.processingTime,
        timestamp: command.timestamp
      };

      await this.databaseManager.saveVoiceInteraction(interaction as VoiceInteraction);
    } catch (error) {
      console.error('Failed to record voice interaction:', error);
    }
  }

  private generateId(): string {
    return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get main window
   */
  getMainWindow(): BrowserWindow | null {
    return this.mainWindow;
  }

  /**
   * Emergency shutdown
   */
  async emergencyShutdown(): Promise<void> {
    console.log('Emergency shutdown initiated');
    try {
      await this.stop();
    } catch (error) {
      console.error('Error during emergency shutdown:', error);
    }
    app.quit();
  }
}