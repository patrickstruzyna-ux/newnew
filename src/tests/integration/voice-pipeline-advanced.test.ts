import { SpeechRecognitionService } from '../../main/voice/SpeechRecognitionService';
import { NaturalLanguageProcessor } from '../../main/voice/NaturalLanguageProcessor';
import { ProjectMatcher } from '../../main/context/ProjectMatcher';
import { ConfidenceScorer } from '../../main/context/ConfidenceScorer';
import { ProjectNavigationHandler } from '../../main/commands/ProjectNavigationHandler';
import { FileOperationHandler } from '../../main/commands/FileOperationHandler';
import { EventEmitter } from 'events';
import { Project, ProjectType, VoiceInteraction } from '../../types';

interface ConversationContext {
  lastProject?: Project;
  lastCommand?: string;
  sessionHistory: VoiceInteraction[];
  userPreferences: Map<string, any>;
}

describe('Voice Pipeline Advanced Integration Tests', () => {
  let nlpProcessor: NaturalLanguageProcessor;
  let projectMatcher: ProjectMatcher;
  let confidenceScorer: ConfidenceScorer;
  let navigationHandler: ProjectNavigationHandler;
  let fileHandler: FileOperationHandler;
  let conversationContext: ConversationContext;
  let projects: Project[];

  beforeEach(async () => {
    // Initialize components
    nlpProcessor = new NaturalLanguageProcessor();
    projectMatcher = new ProjectMatcher();
    confidenceScorer = new ConfidenceScorer();
    navigationHandler = new ProjectNavigationHandler();
    fileHandler = new FileOperationHandler();

    // Setup conversation context
    conversationContext = {
      sessionHistory: [],
      userPreferences: new Map()
    };

    // Setup mock projects
    projects = [
      {
        id: 'proj1',
        name: 'E-commerce Frontend',
        type: ProjectType.REACT,
        path: '/Users/test/projects/ecommerce-frontend',
        description: 'React-based e-commerce platform',
        tags: ['react', 'typescript', 'ecommerce', 'frontend'],
        lastModified: new Date('2024-01-15'),
        fileCount: 200,
        dependencies: [],
        technologies: ['React', 'TypeScript', 'Redux', 'Material-UI']
      },
      {
        id: 'proj2',
        name: 'E-commerce API',
        type: ProjectType.NODE,
        path: '/Users/test/projects/ecommerce-api',
        description: 'Node.js API for e-commerce platform',
        tags: ['node', 'express', 'api', 'backend'],
        lastModified: new Date('2024-01-18'),
        fileCount: 150,
        dependencies: [],
        technologies: ['Node.js', 'Express', 'MongoDB', 'JWT']
      },
      {
        id: 'proj3',
        name: 'Data Analytics',
        type: ProjectType.PYTHON,
        path: '/Users/test/projects/data-analytics',
        description: 'Python data analysis and visualization',
        tags: ['python', 'data', 'analytics', 'ml'],
        lastModified: new Date('2024-01-20'),
        fileCount: 80,
        dependencies: [],
        technologies: ['Python', 'Pandas', 'NumPy', 'Matplotlib']
      }
    ];

    await projectMatcher.initialize(projects);
  });

  describe('Multi-turn Conversations', () => {
    test('should maintain context across multiple related commands', async () => {
      // Turn 1: "Show me React projects"
      const turn1 = await processCommand('show me React projects');
      expect(turn1.success).toBe(true);
      expect(turn1.data?.projects).toBeDefined();
      
      // Update context
      conversationContext.lastCommand = 'list_projects';
      conversationContext.sessionHistory.push({
        id: 'int1',
        timestamp: new Date(),
        transcript: 'show me React projects',
        intent: 'list_projects',
        confidence: turn1.confidence,
        projectId: null,
        success: true,
        response: 'Listed React projects'
      });

      // Turn 2: "Open the first one" (should reference the React project)
      const turn2 = await processCommand('open the first one', conversationContext);
      expect(turn2.success).toBe(true);
      expect(turn2.data?.project?.name).toBe('E-commerce Frontend');

      // Turn 3: "Show me its dependencies" (should analyze the opened project)
      const turn3 = await processCommand('show me its dependencies', conversationContext);
      expect(turn3.success).toBe(true);
    });

    test('should handle pronoun resolution in context', async () => {
      // Establish context with a specific project
      conversationContext.lastProject = projects[0]; // E-commerce Frontend
      
      const commands = [
        'analyze it',           // Should analyze the E-commerce Frontend
        'show its files',       // Should show files in the same project
        'find its README',      // Should find README in the same project
        'check its status'      // Should check status of the same project
      ];

      for (const command of commands) {
        const result = await processCommand(command, conversationContext);
        expect(result.success).toBe(true);
        expect(result.data?.project?.id).toBe(projects[0].id);
      }
    });

    test('should handle comparative references', async () => {
      // Turn 1: "Open React project"
      const turn1 = await processCommand('open React project');
      conversationContext.lastProject = projects[0]; // E-commerce Frontend

      // Turn 2: "Now show me the Node project instead"
      const turn2 = await processCommand('now show me the Node project instead', conversationContext);
      expect(turn2.success).toBe(true);
      expect(turn2.data?.project?.type).toBe(ProjectType.NODE);
      
      // Turn 3: "Compare them" (should compare React and Node projects)
      const turn3 = await processCommand('compare them', conversationContext);
      expect(turn3.success).toBe(true);
    });
  });

  describe('Command Chaining and Sequences', () => {
    test('should execute logical command sequences', async () => {
      const sequence = [
        'scan all projects',
        'list React projects', 
        'open the most recent one',
        'analyze its structure',
        'show me the largest files'
      ];

      let lastResult: any = null;
      
      for (let i = 0; i < sequence.length; i++) {
        const command = sequence[i];
        const result = await processCommand(command, conversationContext);
        
        // Update context based on result
        if (result.data?.project) {
          conversationContext.lastProject = result.data.project;
        }
        
        // Add to session history
        conversationContext.sessionHistory.push({
          id: `seq${i}`,
          timestamp: new Date(),
          transcript: command,
          intent: result.actionTaken || 'unknown',
          confidence: result.confidence,
          projectId: result.data?.project?.id || null,
          success: result.success,
          response: result.message
        });

        lastResult = result;
        
        // Each command should build on the previous
        expect(result.success).toBe(true);
      }

      // Final result should have rich context
      expect(lastResult.data?.project).toBeDefined();
      expect(conversationContext.sessionHistory).toHaveLength(5);
    });

    test('should handle workflow interruptions gracefully', async () => {
      // Start a workflow
      await processCommand('start analyzing all projects');
      
      // Interrupt with different command
      const interruptResult = await processCommand('open React project instead');
      expect(interruptResult.success).toBe(true);
      
      // Resume workflow
      const resumeResult = await processCommand('continue the analysis');
      expect(resumeResult.success).toBe(true);
    });

    test('should support conditional command execution', async () => {
      // "Open React project if it exists, otherwise show me all projects"
      const transcript = 'open React project if it exists otherwise show me all projects';
      
      const nlpResult = await nlpProcessor.processText(transcript);
      
      // Should recognize conditional structure
      expect(nlpResult.entities).toContainEqual(
        expect.objectContaining({
          type: 'conditional',
          value: 'if_exists'
        })
      );

      const projectMatches = await projectMatcher.findRelevantProjects(
        nlpResult.intent,
        nlpResult.entities,
        nlpResult.keywords
      );

      // Should find React project and execute primary command
      expect(projectMatches.length).toBeGreaterThan(0);
      expect(projectMatches[0].project.type).toBe(ProjectType.REACT);
    });
  });

  describe('User Preference Learning', () => {
    test('should learn from user corrections', async () => {
      // Initial command with ambiguous project reference
      const result1 = await processCommand('open the web project');
      
      // Simulate user selecting specific project after clarification
      const userSelection = projects[0]; // E-commerce Frontend
      conversationContext.userPreferences.set('web_project_preference', userSelection.id);
      
      // Same command should now resolve correctly
      const result2 = await processCommand('open the web project', conversationContext);
      expect(result2.data?.project?.id).toBe(userSelection.id);
    });

    test('should adapt to user language patterns', async () => {
      // User consistently uses "webapp" to mean React projects
      const patterns = [
        'show webapp',
        'open the webapp',
        'analyze webapp dependencies'
      ];

      for (const pattern of patterns) {
        const result = await processCommand(pattern);
        // Simulate user always selecting React projects
        conversationContext.userPreferences.set('webapp_pattern', ProjectType.REACT);
      }

      // New command with same pattern should automatically resolve
      const result = await processCommand('find webapp files', conversationContext);
      expect(result.data?.project?.type).toBe(ProjectType.REACT);
    });

    test('should remember frequently accessed projects', async () => {
      const reactProject = projects[0];
      
      // Access React project multiple times
      for (let i = 0; i < 5; i++) {
        await processCommand('open React project');
        conversationContext.sessionHistory.push({
          id: `freq${i}`,
          timestamp: new Date(),
          transcript: 'open React project',
          intent: 'open_project',
          confidence: 0.9,
          projectId: reactProject.id,
          success: true,
          response: `Opened ${reactProject.name}`
        });
      }

      // Ambiguous command should prefer frequently used project
      const result = await processCommand('open project', conversationContext);
      expect(result.data?.project?.id).toBe(reactProject.id);
    });
  });

  describe('Error Recovery and Fallbacks', () => {
    test('should recover from misheard commands', async () => {
      // Simulate misheard command
      const misheared = 'opin rekt projict'; // "open React project"
      
      const result = await processCommand(misheared);
      
      // Should still recognize intent despite errors
      expect(result.success).toBe(true);
      expect(result.data?.project?.type).toBe(ProjectType.REACT);
    });

    test('should provide smart suggestions for failed commands', async () => {
      const result = await processCommand('open Django project'); // No Django project exists
      
      expect(result.success).toBe(false);
      expect(result.suggestions).toBeDefined();
      expect(result.suggestions).toContain('Did you mean "Python project"?');
      expect(result.suggestions).toContain('List all projects');
    });

    test('should handle partial information gracefully', async () => {
      const result = await processCommand('show files'); // No project specified
      
      expect(result.success).toBe(false);
      expect(result.actionTaken).toBe('request_clarification');
      expect(result.suggestions).toContain('Specify which project');
    });

    test('should timeout gracefully on long operations', async () => {
      // Mock a long-running operation
      const startTime = Date.now();
      const result = await processCommand('analyze all projects deeply');
      const endTime = Date.now();
      
      // Should not hang indefinitely
      expect(endTime - startTime).toBeLessThan(5000); // 5 second max
      expect(result).toBeDefined();
    });
  });

  describe('Voice Command Variations', () => {
    test('should handle different phrasings for same intent', async () => {
      const variations = [
        'open React project',
        'launch the React application',
        'start React project',
        'open React app',
        'show me React project',
        'display React project'
      ];

      for (const variation of variations) {
        const result = await processCommand(variation);
        expect(result.success).toBe(true);
        expect(result.data?.project?.type).toBe(ProjectType.REACT);
      }
    });

    test('should handle technical terminology variations', async () => {
      const variations = [
        'show dependencies',
        'list packages',
        'display imports',
        'show requirements',
        'list libraries'
      ];

      for (const variation of variations) {
        const result = await processCommand(`${variation} for React project`);
        expect(result.success).toBe(true);
        expect(['show_dependencies', 'find_files'].includes(result.actionTaken)).toBe(true);
      }
    });

    test('should handle casual vs formal language', async () => {
      const casual = 'hey, can you open that React thing?';
      const formal = 'Please open the React project, thank you.';

      const casualResult = await processCommand(casual);
      const formalResult = await processCommand(formal);

      expect(casualResult.success).toBe(true);
      expect(formalResult.success).toBe(true);
      expect(casualResult.data?.project?.type).toBe(ProjectType.REACT);
      expect(formalResult.data?.project?.type).toBe(ProjectType.REACT);
    });
  });

  // Helper function to process commands with context
  async function processCommand(transcript: string, context?: ConversationContext): Promise<any> {
    const nlpResult = await nlpProcessor.processText(transcript);
    
    // Apply context if available
    let contextualProject: Project | undefined;
    if (context?.lastProject) {
      contextualProject = context.lastProject;
    }

    const projectMatches = await projectMatcher.findMatches(
      nlpResult.entities,
      contextualProject
    );

    // Consider user preferences
    if (context?.userPreferences) {
      // Apply learned preferences to improve matching
      // This would be implemented in the actual system
    }

    const confidenceScore = confidenceScorer.calculateOverallConfidence(
      nlpResult,
      projectMatches,
      context?.sessionHistory || []
    );

    // Route to appropriate handler based on intent
    let result;
    switch (nlpResult.intent.name) {
      case 'open_project':
      case 'list_projects':
      case 'find_project':
        result = await navigationHandler.handleCommand(
          nlpResult.intent,
          nlpResult.entities,
          projectMatches,
          confidenceScore,
          nlpResult
        );
        break;
      
      case 'find_files':
      case 'open_file':
      case 'show_recent_files':
        result = await fileHandler.handleCommand(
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
          message: 'Command not recognized',
          executionTime: 0,
          confidence: 0,
          actionTaken: 'unknown_command'
        };
    }

    return result;
  }
});