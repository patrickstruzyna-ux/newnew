import { SpeechRecognitionService } from '../../main/voice/SpeechRecognitionService';
import { NaturalLanguageProcessor } from '../../main/voice/NaturalLanguageProcessor';
import { ProjectMatcher } from '../../main/context/ProjectMatcher';
import { ConfidenceScorer } from '../../main/context/ConfidenceScorer';
import { ProjectNavigationHandler } from '../../main/commands/ProjectNavigationHandler';
import { ProjectAnalysisHandler } from '../../main/commands/ProjectAnalysisHandler';
import { FileOperationHandler } from '../../main/commands/FileOperationHandler';
import { MaintenanceCommandHandler } from '../../main/commands/MaintenanceCommandHandler';
import { EventEmitter } from 'events';
import { Project, ProjectType, VoiceInteraction } from '../../types';
import { ApplicationController } from '../../main/core/ApplicationController';

// Mock implementations for testing
class MockSpeechRecognitionService extends EventEmitter {
  private isListening = false;
  private mockResults: string[] = [];

  constructor() {
    super();
  }

  setMockResults(results: string[]): void {
    this.mockResults = results;
  }

  async startListening(): Promise<void> {
    this.isListening = true;
    this.emit('listeningStarted');
    
    // Simulate speech recognition results
    setTimeout(() => {
      if (this.isListening && this.mockResults.length > 0) {
        const result = this.mockResults.shift();
        this.emit('result', {
          transcript: result,
          confidence: 0.9,
          isFinal: true
        });
      }
    }, 100);
  }

  async stopListening(): Promise<void> {
    this.isListening = false;
    this.emit('listingStopped');
  }

  isCurrentlyListening(): boolean {
    return this.isListening;
  }
}

class MockApplicationController extends EventEmitter {
  private projects: Project[] = [];

  constructor() {
    super();
    this.setupMockProjects();
  }

  private setupMockProjects(): void {
    this.projects = [
      {
        id: 'proj1',
        name: 'React Dashboard',
        type: ProjectType.REACT,
        path: '/Users/test/projects/react-dashboard',
        description: 'Admin dashboard built with React',
        tags: ['react', 'typescript', 'dashboard'],
        lastModified: new Date('2024-01-15'),
        fileCount: 150,
        dependencies: [],
        technologies: ['React', 'TypeScript', 'Webpack']
      },
      {
        id: 'proj2',
        name: 'Python API',
        type: ProjectType.PYTHON,
        path: '/Users/test/projects/python-api',
        description: 'REST API built with Flask',
        tags: ['python', 'flask', 'api'],
        lastModified: new Date('2024-01-20'),
        fileCount: 75,
        dependencies: [],
        technologies: ['Python', 'Flask', 'SQLAlchemy']
      },
      {
        id: 'proj3',
        name: 'Node Backend',
        type: ProjectType.NODE,
        path: '/Users/test/projects/node-backend',
        description: 'Express.js backend service',
        tags: ['node', 'express', 'backend'],
        lastModified: new Date('2024-01-18'),
        fileCount: 120,
        dependencies: [],
        technologies: ['Node.js', 'Express', 'MongoDB']
      }
    ];
  }

  async getProjects(): Promise<Project[]> {
    return this.projects;
  }

  async processVoiceCommand(transcript: string): Promise<any> {
    // Mock implementation
    return {
      success: true,
      command: transcript,
      result: 'Command processed successfully'
    };
  }

  getStatus(): any {
    return {
      status: 'running',
      statistics: {
        totalProjects: this.projects.length,
        totalFiles: this.projects.reduce((sum, p) => sum + (p.fileCount || 0), 0)
      }
    };
  }

  getMainWindow(): any {
    return null; // Mock window
  }
}

describe('Voice Processing Pipeline Integration Tests', () => {
  let speechService: MockSpeechRecognitionService;
  let nlpProcessor: NaturalLanguageProcessor;
  let projectMatcher: ProjectMatcher;
  let confidenceScorer: ConfidenceScorer;
  let navigationHandler: ProjectNavigationHandler;
  let analysisHandler: ProjectAnalysisHandler;
  let fileHandler: FileOperationHandler;
  let maintenanceHandler: MaintenanceCommandHandler;
  let appController: MockApplicationController;
  let projects: Project[];

  beforeEach(async () => {
    // Initialize components
    speechService = new MockSpeechRecognitionService();
    nlpProcessor = new NaturalLanguageProcessor();
    appController = new MockApplicationController();
    projects = await appController.getProjects();
    
    projectMatcher = new ProjectMatcher();
    confidenceScorer = new ConfidenceScorer();
    navigationHandler = new ProjectNavigationHandler();
    analysisHandler = new ProjectAnalysisHandler();
    fileHandler = new FileOperationHandler();
    maintenanceHandler = new MaintenanceCommandHandler();

    // Set up project matcher with mock projects
    await projectMatcher.initialize(projects);
  });

  afterEach(() => {
    speechService.removeAllListeners();
    nlpProcessor.removeAllListeners();
  });

  describe('Complete Pipeline Flow', () => {
    test('should process "open React project" command end-to-end', async () => {
      const transcript = 'open React project';
      const expectedProjectName = 'React Dashboard';
      
      // Step 1: Speech Recognition (mocked)
      speechService.setMockResults([transcript]);
      
      // Step 2: Natural Language Processing
      const nlpResult = await nlpProcessor.processText(transcript);
      
      expect(nlpResult.intent.name).toBe('open_project');
      expect(nlpResult.entities).toContainEqual(
        expect.objectContaining({
          type: 'technology',
          value: 'React'
        })
      );

      // Step 3: Project Matching
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );

      expect(projectMatches).toHaveLength(1);
      expect(projectMatches[0].project.name).toBe(expectedProjectName);
      expect(projectMatches[0].confidence).toBeGreaterThan(0.7);

      // Step 4: Confidence Scoring
      const confidenceScore = confidenceScorer.calculateOverallConfidence(
        nlpResult,
        projectMatches,
        []
      );

      expect(confidenceScore.overall).toBeGreaterThan(0.6);
      expect(confidenceScore.breakdown.intent).toBeGreaterThan(0.8);

      // Step 5: Command Execution
      const result = await navigationHandler.handleCommand(
        nlpResult.intent,
        nlpResult.entities,
        projectMatches,
        confidenceScore,
        nlpResult
      );

      expect(result.success).toBe(true);
      expect(result.actionTaken).toBe('open_project');
      expect(result.data?.project?.name).toBe(expectedProjectName);
    });

    test('should process "analyze Python project" command end-to-end', async () => {
      const transcript = 'analyze Python project';
      const expectedProjectName = 'Python API';
      
      // Complete pipeline processing
      const nlpResult = await nlpProcessor.processText(transcript);
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );
      const confidenceScore = confidenceScorer.calculateOverallConfidence(
        nlpResult,
        projectMatches,
        []
      );

      // Verify NLP parsing
      expect(nlpResult.intent.name).toBe('analyze_project');
      expect(nlpResult.entities).toContainEqual(
        expect.objectContaining({
          type: 'language',
          value: 'Python'
        })
      );

      // Verify project matching
      expect(projectMatches).toHaveLength(1);
      expect(projectMatches[0].project.name).toBe(expectedProjectName);

      // Execute analysis command
      const result = await analysisHandler.handleCommand(
        nlpResult.intent,
        nlpResult.entities,
        projectMatches,
        confidenceScore,
        nlpResult
      );

      expect(result.success).toBe(true);
      expect(result.actionTaken).toBe('analyze_project');
      expect(result.data?.project?.name).toBe(expectedProjectName);
      expect(result.data?.structure).toBeDefined();
      expect(result.data?.technologies).toBeDefined();
    });

    test('should process "find files in Node project" command end-to-end', async () => {
      const transcript = 'find files in Node project';
      
      const nlpResult = await nlpProcessor.processText(transcript);
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );
      const confidenceScore = confidenceScorer.calculateOverallConfidence(
        nlpResult,
        projectMatches,
        []
      );

      // Verify intent and entities
      expect(nlpResult.intent.name).toBe('find_files');
      expect(nlpResult.entities).toContainEqual(
        expect.objectContaining({
          type: 'technology',
          value: 'Node'
        })
      );

      // Verify project matching
      expect(projectMatches[0].project.name).toBe('Node Backend');

      // Execute file operation
      const result = await fileHandler.handleCommand(
        nlpResult.intent,
        nlpResult.entities,
        projectMatches,
        confidenceScore,
        nlpResult
      );

      expect(result.success).toBe(true);
      expect(result.actionTaken).toBe('find_files');
    });

    test('should process "scan all projects" maintenance command', async () => {
      const transcript = 'scan all projects';
      
      const nlpResult = await nlpProcessor.processText(transcript);
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );
      const confidenceScore = confidenceScorer.calculateOverallConfidence(
        nlpResult,
        projectMatches,
        []
      );

      // Verify maintenance command recognition
      expect(nlpResult.intent.name).toBe('scan_projects');

      // Execute maintenance command
      const result = await maintenanceHandler.handleCommand(
        nlpResult.intent,
        nlpResult.entities,
        projectMatches,
        confidenceScore,
        nlpResult
      );

      expect(result.success).toBe(true);
      expect(result.actionTaken).toBe('scan_started');
      expect(result.data?.operation).toBeDefined();
    });
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle ambiguous project references', async () => {
      const transcript = 'open project'; // No specific project mentioned
      
      const nlpResult = await nlpProcessor.processText(transcript);
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );
      const confidenceScore = confidenceScorer.calculateOverallConfidence(
        nlpResult,
        projectMatches,
        []
      );

      const result = await navigationHandler.handleCommand(
        nlpResult.intent,
        nlpResult.entities,
        projectMatches,
        confidenceScore,
        nlpResult
      );

      // Should request clarification
      expect(result.success).toBe(false);
      expect(result.actionTaken).toBe('request_clarification');
      expect(result.suggestions).toBeDefined();
      expect(result.suggestions?.length).toBeGreaterThan(0);
    });

    test('should handle unknown project references', async () => {
      const transcript = 'open Django project'; // No Django project exists
      
      const nlpResult = await nlpProcessor.processText(transcript);
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );
      const confidenceScore = confidenceScorer.calculateOverallConfidence(
        nlpResult,
        projectMatches,
        []
      );

      const result = await navigationHandler.handleCommand(
        nlpResult.intent,
        nlpResult.entities,
        projectMatches,
        confidenceScore,
        nlpResult
      );

      expect(result.success).toBe(false);
      expect(result.actionTaken).toBe('project_not_found');
      expect(result.suggestions).toContain('List all projects');
    });

    test('should handle unclear voice commands', async () => {
      const transcript = 'show me the thing'; // Very vague command
      
      const nlpResult = await nlpProcessor.processText(transcript);
      
      // Should have low confidence intent
      expect(nlpResult.intent.confidence).toBeLessThan(0.5);
      expect(nlpResult.intent.name).toBe('unknown_intent');
    });

    test('should handle commands with spelling variations', async () => {
      const transcript = 'analys React projct'; // Misspelled words
      
      const nlpResult = await nlpProcessor.processText(transcript);
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );

      // Should still recognize intent despite spelling errors
      expect(nlpResult.intent.name).toBe('analyze_project');
      expect(projectMatches).toHaveLength(1);
      expect(projectMatches[0].project.name).toBe('React Dashboard');
    });
  });

  describe('Context Learning and Adaptation', () => {
    test('should improve confidence with repeated interactions', async () => {
      const transcript = 'open React project';
      
      // First interaction
      const nlpResult1 = await nlpProcessor.processText(transcript);
      const projectMatches1 = await projectMatcher.findRelevantProjects(
        nlpResult1.intent,
        nlpResult1.entities,
        nlpResult1.keywords
      );
      const confidence1 = confidenceScorer.calculateOverallConfidence(
        nlpResult1,
        projectMatches1,
        []
      );

      // Simulate user confirmation (positive feedback)
      confidenceScorer.updateFromUserFeedback(
        nlpResult1.intent.name,
        projectMatches1[0].project.id,
        true
      );

      // Second interaction with same command
      const nlpResult2 = await nlpProcessor.processText(transcript);
      const projectMatches2 = await projectMatcher.findRelevantProjects(
        nlpResult2.intent,
        nlpResult2.entities,
        nlpResult2.keywords
      );
      const confidence2 = confidenceScorer.calculateOverallConfidence(
        nlpResult2,
        projectMatches2,
        []
      );

      // Confidence should improve
      expect(confidence2.overall).toBeGreaterThanOrEqual(confidence1.overall);
    });

    test('should handle contextual follow-up commands', async () => {
      // First command: "open React project"
      const transcript1 = 'open React project';
      const nlpResult1 = await nlpProcessor.processText(transcript1);
      const projectMatches1 = await projectMatcher.findRelevantProjects(
        nlpResult1.intent,
        nlpResult1.entities,
        nlpResult1.keywords
      );

      // Simulate setting context
      const lastProject = projectMatches1[0].project;
      
      // Follow-up command: "analyze this project"
      const transcript2 = 'analyze this project';
      const nlpResult2 = await nlpProcessor.processText(transcript2);
      
      // Should be able to use context from previous command
      expect(nlpResult2.intent.name).toBe('analyze_project');
      
      // Project matcher should consider context
      const projectMatches2 = await projectMatcher.findMatches(
        nlpResult2.entities,
        lastProject
      );

      expect(projectMatches2[0].project.id).toBe(lastProject.id);
    });
  });

  describe('Performance and Timing', () => {
    test('should process commands within acceptable time limits', async () => {
      const transcript = 'list all projects';
      const startTime = Date.now();
      
      const nlpResult = await nlpProcessor.processText(transcript);
      const nlpTime = Date.now() - startTime;
      
      const matchStartTime = Date.now();
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );
      const matchTime = Date.now() - matchStartTime;
      
      const confidenceScore = confidenceScorer.calculateOverallConfidence(
        nlpResult,
        projectMatches,
        []
      );
      
      const commandStartTime = Date.now();
      const result = await navigationHandler.handleCommand(
        nlpResult.intent,
        nlpResult.entities,
        projectMatches,
        confidenceScore,
        nlpResult
      );
      const commandTime = Date.now() - commandStartTime;
      
      const totalTime = Date.now() - startTime;

      // Performance assertions
      expect(nlpTime).toBeLessThan(500); // NLP should complete in under 500ms
      expect(matchTime).toBeLessThan(200); // Matching should be fast
      expect(commandTime).toBeLessThan(100); // Command execution should be very fast
      expect(totalTime).toBeLessThan(1000); // Total pipeline under 1 second
      
      expect(result.executionTime).toBeDefined();
      expect(result.executionTime).toBeGreaterThan(0);
    });

    test('should handle concurrent voice commands gracefully', async () => {
      const commands = [
        'list all projects',
        'open React project',
        'analyze Python project'
      ];

      // Process commands concurrently
      const promises = commands.map(async (transcript) => {
        const nlpResult = await nlpProcessor.processText(transcript);
        const projectMatches = await projectMatcher.findRelevantProjects(
          nlpResult.intent,
          nlpResult.entities,
          nlpResult.keywords
        );
        const confidenceScore = confidenceScorer.calculateOverallConfidence(
          nlpResult,
          projectMatches,
          []
        );

        return await navigationHandler.handleCommand(
          nlpResult.intent,
          nlpResult.entities,
          projectMatches,
          confidenceScore,
          nlpResult
        );
      });

      const results = await Promise.all(promises);

      // All commands should complete successfully
      results.forEach((result, index) => {
        expect(result).toBeDefined();
        expect(result.executionTime).toBeGreaterThan(0);
        expect(typeof result.success).toBe('boolean');
      });
    });
  });

  describe('Integration with Real Components', () => {
    test('should integrate with speech recognition events', (done) => {
      const expectedTranscript = 'test voice command';
      
      speechService.setMockResults([expectedTranscript]);
      
      speechService.on('result', async (result) => {
        expect(result.transcript).toBe(expectedTranscript);
        expect(result.confidence).toBeGreaterThan(0.5);
        expect(result.isFinal).toBe(true);
        
        // Process the transcript through the pipeline
        const nlpResult = await nlpProcessor.processText(result.transcript);
        expect(nlpResult).toBeDefined();
        expect(nlpResult.originalText).toBe(expectedTranscript);
        
        done();
      });

      speechService.startListening();
    });

    test('should emit proper events during pipeline execution', async () => {
      const events: string[] = [];
      
      // Set up event listeners
      navigationHandler.on('commandExecuted', () => events.push('commandExecuted'));
      navigationHandler.on('commandError', () => events.push('commandError'));
      
      const transcript = 'open React project';
      const nlpResult = await nlpProcessor.processText(transcript);
      const projectMatches = await projectMatcher.findMatches(
        nlpResult.entities
      );
      const confidenceScore = confidenceScorer.calculateOverallConfidence(
        nlpResult,
        projectMatches,
        []
      );

      await navigationHandler.handleCommand(
        nlpResult.intent,
        nlpResult.entities,
        projectMatches,
        confidenceScore,
        nlpResult
      );

      expect(events).toContain('commandExecuted');
    });
  });
});