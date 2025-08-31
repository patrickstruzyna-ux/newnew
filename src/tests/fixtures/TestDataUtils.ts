import { MockDataFactory } from './MockDataFactory';
import { TestProjectGenerator } from './TestProjectGenerator';
import { Project, VoiceInteraction, ProjectFile } from '../../types';
import * as fs from 'fs-extra';
import * as path from 'path';

/**
 * Test Data Utilities
 * Provides comprehensive test data management and fixtures
 */
export class TestDataUtils {
  private static testDataDir = path.join(process.cwd(), 'test-data');

  /**
   * Initialize complete test environment
   */
  static async initializeTestEnvironment(): Promise<{
    projects: Project[];
    files: ProjectFile[];
    voiceInteractions: VoiceInteraction[];
    projectPaths: string[];
  }> {
    // Ensure test data directory exists
    await fs.ensureDir(this.testDataDir);

    // Reset mock data counters for consistent data
    MockDataFactory.resetCounters();

    // Generate mock data
    const mockData = MockDataFactory.generateCompleteTestDataset();

    // Generate actual project structures
    const projectPaths = await TestProjectGenerator.generateAllTestProjects();

    // Save test data to files for persistence
    await this.saveTestDataToFiles(mockData);

    return {
      ...mockData,
      projectPaths
    };
  }

  /**
   * Save test data to JSON files
   */
  static async saveTestDataToFiles(data: {
    projects: Project[];
    files: ProjectFile[];
    voiceInteractions: VoiceInteraction[];
  }): Promise<void> {
    const dataFiles = [
      { name: 'projects.json', data: data.projects },
      { name: 'files.json', data: data.files },
      { name: 'voice-interactions.json', data: data.voiceInteractions }
    ];

    for (const file of dataFiles) {
      const filePath = path.join(this.testDataDir, file.name);
      await fs.writeJson(filePath, file.data, { spaces: 2 });
    }
  }

  /**
   * Load test data from files
   */
  static async loadTestDataFromFiles(): Promise<{
    projects: Project[];
    files: ProjectFile[];
    voiceInteractions: VoiceInteraction[];
  }> {
    const projectsPath = path.join(this.testDataDir, 'projects.json');
    const filesPath = path.join(this.testDataDir, 'files.json');
    const voicePath = path.join(this.testDataDir, 'voice-interactions.json');

    const [projects, files, voiceInteractions] = await Promise.all([
      fs.readJson(projectsPath).catch(() => []),
      fs.readJson(filesPath).catch(() => []),
      fs.readJson(voicePath).catch(() => [])
    ]);

    return { projects, files, voiceInteractions };
  }

  /**
   * Create test database with mock data
   */
  static async createTestDatabase(dbPath: string): Promise<void> {
    // This would integrate with the actual database schema
    const testData = await this.loadTestDataFromFiles();
    
    // Create SQLite database with test data
    // Implementation would use the actual database classes
    console.log(`Creating test database at ${dbPath} with ${testData.projects.length} projects`);
  }

  /**
   * Generate voice command test scenarios
   */
  static getVoiceCommandTestScenarios(): Array<{
    name: string;
    transcript: string;
    expectedIntent: string;
    expectedEntities: Array<{ type: string; value: string }>;
    expectedConfidence: number;
    expectedResult: string;
  }> {
    return [
      {
        name: 'Simple project listing',
        transcript: 'list all projects',
        expectedIntent: 'list_projects',
        expectedEntities: [
          { type: 'scope', value: 'all' },
          { type: 'object', value: 'projects' }
        ],
        expectedConfidence: 0.95,
        expectedResult: 'project_list_displayed'
      },
      {
        name: 'Technology-specific project search',
        transcript: 'show me React projects',
        expectedIntent: 'list_projects',
        expectedEntities: [
          { type: 'technology', value: 'React' },
          { type: 'object', value: 'projects' }
        ],
        expectedConfidence: 0.88,
        expectedResult: 'filtered_project_list'
      },
      {
        name: 'Project opening command',
        transcript: 'open the e-commerce project',
        expectedIntent: 'open_project',
        expectedEntities: [
          { type: 'project_name', value: 'e-commerce' },
          { type: 'action', value: 'open' }
        ],
        expectedConfidence: 0.85,
        expectedResult: 'project_opened'
      },
      {
        name: 'File search command',
        transcript: 'find TypeScript files in React project',
        expectedIntent: 'find_files',
        expectedEntities: [
          { type: 'file_type', value: 'TypeScript' },
          { type: 'technology', value: 'React' },
          { type: 'scope', value: 'project' }
        ],
        expectedConfidence: 0.82,
        expectedResult: 'files_found'
      },
      {
        name: 'Project analysis command',
        transcript: 'analyze the Python data analytics project',
        expectedIntent: 'analyze_project',
        expectedEntities: [
          { type: 'technology', value: 'Python' },
          { type: 'project_type', value: 'data analytics' },
          { type: 'action', value: 'analyze' }
        ],
        expectedConfidence: 0.78,
        expectedResult: 'analysis_completed'
      },
      {
        name: 'Maintenance command',
        transcript: 'scan all directories for new projects',
        expectedIntent: 'scan_projects',
        expectedEntities: [
          { type: 'scope', value: 'all directories' },
          { type: 'target', value: 'new projects' }
        ],
        expectedConfidence: 0.91,
        expectedResult: 'scan_initiated'
      }
    ];
  }

  /**
   * Generate project analysis test cases
   */
  static getProjectAnalysisTestCases(): Array<{
    projectName: string;
    projectType: string;
    expectedTechnologies: string[];
    expectedFileTypes: string[];
    expectedDependencyCount: number;
    expectedHealthScore: number;
  }> {
    return [
      {
        projectName: 'react-ecommerce-frontend',
        projectType: 'react',
        expectedTechnologies: ['React', 'TypeScript', 'Vite'],
        expectedFileTypes: ['.tsx', '.ts', '.css', '.json'],
        expectedDependencyCount: 15,
        expectedHealthScore: 85
      },
      {
        projectName: 'node-blog-api',
        projectType: 'node',
        expectedTechnologies: ['Node.js', 'Express', 'MongoDB'],
        expectedFileTypes: ['.js', '.ts', '.json'],
        expectedDependencyCount: 12,
        expectedHealthScore: 78
      },
      {
        projectName: 'python-data-analytics',
        projectType: 'python',
        expectedTechnologies: ['Python', 'Flask', 'Pandas'],
        expectedFileTypes: ['.py', '.txt', '.md'],
        expectedDependencyCount: 8,
        expectedHealthScore: 82
      }
    ];
  }

  /**
   * Generate error scenarios for testing
   */
  static getErrorTestScenarios(): Array<{
    name: string;
    scenario: string;
    expectedError: string;
    expectedRecovery: string;
  }> {
    return [
      {
        name: 'Project not found',
        scenario: 'User requests to open non-existent project',
        expectedError: 'project_not_found',
        expectedRecovery: 'suggest_similar_projects'
      },
      {
        name: 'Ambiguous voice command',
        scenario: 'User says "open project" without specifying which one',
        expectedError: 'ambiguous_command',
        expectedRecovery: 'request_clarification'
      },
      {
        name: 'Low confidence recognition',
        scenario: 'Voice command recognized with low confidence',
        expectedError: 'low_confidence',
        expectedRecovery: 'request_retry'
      },
      {
        name: 'File access denied',
        scenario: 'Attempt to access protected file or directory',
        expectedError: 'access_denied',
        expectedRecovery: 'request_permissions'
      },
      {
        name: 'Database connection failure',
        scenario: 'Database becomes unavailable during operation',
        expectedError: 'database_error',
        expectedRecovery: 'retry_with_fallback'
      }
    ];
  }

  /**
   * Generate performance test data
   */
  static getPerformanceTestData(): {
    largeProjectCount: number;
    filesPerProject: number;
    voiceCommandsPerMinute: number;
    expectedResponseTime: number;
    maxMemoryUsage: number;
  } {
    return {
      largeProjectCount: 100,
      filesPerProject: 500,
      voiceCommandsPerMinute: 20,
      expectedResponseTime: 1000, // milliseconds
      maxMemoryUsage: 512 // MB
    };
  }

  /**
   * Create specific test scenarios for integration tests
   */
  static createIntegrationTestScenarios(): Array<{
    name: string;
    steps: Array<{
      action: string;
      data?: any;
      expectedResult: string;
    }>;
  }> {
    return [
      {
        name: 'Full project discovery workflow',
        steps: [
          {
            action: 'scan_directories',
            data: { directories: ['/test-projects'] },
            expectedResult: 'scan_completed'
          },
          {
            action: 'voice_command',
            data: { transcript: 'list all projects' },
            expectedResult: 'projects_listed'
          },
          {
            action: 'voice_command',
            data: { transcript: 'open React project' },
            expectedResult: 'project_opened'
          },
          {
            action: 'voice_command',
            data: { transcript: 'analyze this project' },
            expectedResult: 'analysis_displayed'
          }
        ]
      },
      {
        name: 'Multi-turn conversation workflow',
        steps: [
          {
            action: 'voice_command',
            data: { transcript: 'show me Python projects' },
            expectedResult: 'python_projects_filtered'
          },
          {
            action: 'voice_command',
            data: { transcript: 'open the first one' },
            expectedResult: 'first_project_opened'
          },
          {
            action: 'voice_command',
            data: { transcript: 'find all Python files' },
            expectedResult: 'python_files_listed'
          },
          {
            action: 'voice_command',
            data: { transcript: 'show me the largest file' },
            expectedResult: 'largest_file_displayed'
          }
        ]
      }
    ];
  }

  /**
   * Clean up all test data
   */
  static async cleanupTestData(): Promise<void> {
    // Remove test projects
    await TestProjectGenerator.cleanupTestProjects();

    // Remove test data files
    if (await fs.pathExists(this.testDataDir)) {
      await fs.remove(this.testDataDir);
    }
  }

  /**
   * Validate test data integrity
   */
  static async validateTestData(): Promise<{
    valid: boolean;
    issues: string[];
  }> {
    const issues: string[] = [];

    try {
      // Check if test data files exist
      const requiredFiles = ['projects.json', 'files.json', 'voice-interactions.json'];
      for (const file of requiredFiles) {
        const filePath = path.join(this.testDataDir, file);
        if (!await fs.pathExists(filePath)) {
          issues.push(`Missing test data file: ${file}`);
        }
      }

      // Check if test projects exist
      const projectPaths = await TestProjectGenerator.getTestProjectPaths();
      if (projectPaths.length === 0) {
        issues.push('No test projects found');
      }

      // Validate data structure
      const testData = await this.loadTestDataFromFiles();
      if (testData.projects.length === 0) {
        issues.push('No test projects in data files');
      }

    } catch (error) {
      issues.push(`Test data validation error: ${error.message}`);
    }

    return {
      valid: issues.length === 0,
      issues
    };
  }
}