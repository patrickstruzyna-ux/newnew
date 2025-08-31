import { EventEmitter } from 'events';
import { shell } from 'electron';
import * as path from 'path';
import * as fs from 'fs-extra';
import { Project, ProjectFile, Dependency } from '../../types';
import { NLPResult, Entity, Intent } from '../voice/NaturalLanguageProcessor';
import { ProjectMatch } from '../context/ProjectMatcher';
import { ConfidenceScore } from '../context/ConfidenceScorer';
import { CommandExecutionResult } from './ProjectNavigationHandler';

export interface FileSearchOptions {
  maxResults: number;
  includeContent: boolean;
  fileExtensions: string[];
  excludePatterns: string[];
  searchInComments: boolean;
  caseSensitive: boolean;
}

export interface FileSearchResult {
  file: ProjectFile;
  matches: FileMatch[];
  relevanceScore: number;
}

export interface FileMatch {
  line: number;
  column: number;
  content: string;
  context: string;
  matchType: 'filename' | 'content' | 'path' | 'extension';
}

export interface ChangeAnalysis {
  modifiedFiles: FileChange[];
  addedFiles: ProjectFile[];
  deletedFiles: string[];
  summary: ChangeSummary;
  timeRange: TimeRange;
}

export interface FileChange {
  file: ProjectFile;
  changeType: 'modified' | 'renamed' | 'moved';
  previousPath?: string;
  lastModified: Date;
  changeDescription: string;
}

export interface ChangeSummary {
  totalChanges: number;
  fileTypes: Map<string, number>;
  mostActiveDirectories: string[];
  changePattern: string;
}

export interface TimeRange {
  start: Date;
  end: Date;
  description: string;
}

export interface DependencyAnalysis {
  dependencies: DependencyInfo[];
  summary: DependencySummary;
  recommendations: string[];
  securityIssues: SecurityIssue[];
}

export interface DependencyInfo {
  dependency: Dependency;
  usageAnalysis: UsageAnalysis;
  updateInfo: UpdateInfo;
  securityInfo: SecurityInfo;
}

export interface UsageAnalysis {
  importCount: number;
  usageLocations: string[];
  criticalUsage: boolean;
  replaceable: boolean;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  isOutdated: boolean;
  breakingChanges: boolean;
  updateRecommendation: 'urgent' | 'recommended' | 'optional' | 'avoid';
}

export interface SecurityInfo {
  hasVulnerabilities: boolean;
  severityLevel: 'low' | 'medium' | 'high' | 'critical';
  vulnerabilityCount: number;
  lastSecurityAudit: Date;
}

export interface DependencySummary {
  total: number;
  outdated: number;
  vulnerable: number;
  unused: number;
  devDependencies: number;
  productionDependencies: number;
}

export interface SecurityIssue {
  dependency: string;
  vulnerability: string;
  severity: string;
  description: string;
  solution: string;
}

export class FileOperationHandler extends EventEmitter {
  private searchOptions: FileSearchOptions;
  private fileCache: Map<string, ProjectFile[]> = new Map();
  private changeCache: Map<string, ChangeAnalysis> = new Map();
  private dependencyCache: Map<string, DependencyAnalysis> = new Map();

  constructor(options: Partial<FileSearchOptions> = {}) {
    super();

    this.searchOptions = {
      maxResults: 20,
      includeContent: true,
      fileExtensions: [],
      excludePatterns: ['node_modules', '.git', 'dist', 'build'],
      searchInComments: false,
      caseSensitive: false,
      ...options
    };
  }

  /**
   * Handle file operation commands
   */
  async handleCommand(
    intent: Intent,
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore,
    nlpResult: NLPResult
  ): Promise<CommandExecutionResult> {
    const startTime = Date.now();

    try {
      let result: CommandExecutionResult;

      switch (intent.name) {
        case 'find_files':
          result = await this.handleFindFiles(entities, projectMatches, confidenceScore);
          break;

        case 'open_file':
          result = await this.handleOpenFile(entities, projectMatches, confidenceScore);
          break;

        case 'show_recent_files':
          result = await this.handleShowRecentFiles(entities, projectMatches, confidenceScore);
          break;

        case 'show_changes':
          result = await this.handleShowChanges(entities, projectMatches, confidenceScore);
          break;

        case 'list_dependencies':
          result = await this.handleListDependencies(entities, projectMatches, confidenceScore);
          break;

        case 'find_usage':
          result = await this.handleFindUsage(entities, projectMatches, confidenceScore);
          break;

        default:
          result = {
            success: false,
            message: `Unknown file operation command: ${intent.name}`,
            executionTime: Date.now() - startTime,
            confidence: 0,
            actionTaken: 'error'
          };
      }

      this.emit('commandExecuted', {
        intent: intent.name,
        result,
        entities,
        projectMatches: projectMatches.length
      });

      return result;

    } catch (error) {
      const errorResult: CommandExecutionResult = {
        success: false,
        message: `Failed to execute file operation: ${error instanceof Error ? error instanceof Error ? error.message : String(error) : String(error)}`,
        executionTime: Date.now() - startTime,
        confidence: 0,
        actionTaken: 'error'
      };

      this.emit('commandError', {
        intent: intent.name,
        error: error instanceof Error ? error instanceof Error ? error.message : String(error) : String(error),
        entities
      });

      return errorResult;
    }
  }

  /**
   * Handle "find files" command
   */
  private async handleFindFiles(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    // Extract search criteria from entities
    const searchCriteria = this.extractSearchCriteria(entities);
    
    if (!searchCriteria.fileName && !searchCriteria.content && !searchCriteria.extension) {
      return {
        success: false,
        message: "Please specify what files you're looking for - file name, content, or file type.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'insufficient_criteria',
        suggestions: [
          "Try 'find files named config'",
          "Try 'find TypeScript files'",
          "Try 'find files containing authentication'"
        ]
      };
    }

    // Determine target projects
    const targetProjects = projectMatches.length > 0 ? 
      projectMatches.slice(0, 3).map(m => m.project) : 
      await this.getAllProjects();

    if (targetProjects.length === 0) {
      return {
        success: false,
        message: "No projects found to search in. Please specify a project or scan your directories.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_projects',
        suggestions: [
          "List your projects first",
          "Scan directories for projects",
          "Specify a project name"
        ]
      };
    }

    // Perform file search
    const searchResults: FileSearchResult[] = [];
    
    for (const project of targetProjects) {
      try {
        const projectFiles = await this.getProjectFiles(project.id);
        const matches = await this.searchFiles(projectFiles, searchCriteria);
        searchResults.push(...matches);
      } catch (error) {
        console.error(`Error searching in project ${project.name}:`, error);
      }
    }

    // Sort by relevance and limit results
    searchResults.sort((a, b) => b.relevanceScore - a.relevanceScore);
    const limitedResults = searchResults.slice(0, this.searchOptions.maxResults);

    if (limitedResults.length === 0) {
      const criteriaText = this.formatSearchCriteria(searchCriteria);
      return {
        success: false,
        message: `No files found matching ${criteriaText} in ${targetProjects.length} project(s).`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'search_no_results',
        suggestions: [
          "Try broader search terms",
          "Check file extensions",
          "Search in different projects"
        ]
      };
    }

    // Format results for response
    const criteriaText = this.formatSearchCriteria(searchCriteria);
    let message: string;
    
    if (limitedResults.length === 1) {
      message = `Found 1 file matching ${criteriaText}: "${limitedResults[0].file.relativePath}"`;
    } else {
      const fileNames = limitedResults.slice(0, 5).map(r => r.file.relativePath).join(', ');
      message = `Found ${searchResults.length} files matching ${criteriaText}. ` +
        `Top results: ${fileNames}`;
    }

    return {
      success: true,
      message,
      executionTime: 0,
      confidence: confidenceScore.overall,
      actionTaken: 'find_files',
      data: {
        searchCriteria,
        results: limitedResults.map(r => ({
          file: {
            path: r.file.relativePath,
            fullPath: r.file.fullPath,
            type: r.file.type,
            language: r.file.language,
            size: r.file.size,
            lastModified: r.file.lastModified
          },
          matches: r.matches,
          relevanceScore: r.relevanceScore
        })),
        totalFound: searchResults.length,
        projectsSearched: targetProjects.length
      },
      suggestions: [
        `Open "${limitedResults[0].file.relativePath}"`,
        "Search for more specific terms",
        "Show file content"
      ]
    };
  }

  /**
   * Handle "open file" command
   */
  private async handleOpenFile(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    const fileName = entities.find(e => e.type === 'file_name')?.value;
    
    if (!fileName) {
      return {
        success: false,
        message: "Please specify which file you want to open.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_file_specified',
        suggestions: [
          "Try 'open package.json'",
          "Try 'open index.js'",
          "Find files first, then open"
        ]
      };
    }

    // Find the file in project matches
    const targetProject = projectMatches.length > 0 ? projectMatches[0].project : null;
    
    if (!targetProject) {
      return {
        success: false,
        message: `Cannot open "${fileName}" - no project context found. Please specify a project.`,
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_project_context',
        suggestions: [
          "Specify a project first",
          "Try 'find files' to locate the file",
          "List your projects"
        ]
      };
    }

    try {
      const projectFiles = await this.getProjectFiles(targetProject.id);
      const matchingFiles = projectFiles.filter(f => 
        f.relativePath.toLowerCase().includes(fileName.toLowerCase()) ||
        path.basename(f.relativePath).toLowerCase() === fileName.toLowerCase()
      );

      if (matchingFiles.length === 0) {
        return {
          success: false,
          message: `File "${fileName}" not found in project "${targetProject.name}".`,
          executionTime: 0,
          confidence: confidenceScore.overall,
          actionTaken: 'file_not_found',
          suggestions: [
            "Check the file name spelling",
            "Try finding files first",
            "Use partial file names"
          ]
        };
      }

      if (matchingFiles.length > 1) {
        const fileList = matchingFiles.slice(0, 5).map(f => f.relativePath).join(', ');
        return {
          success: false,
          message: `Found ${matchingFiles.length} files matching "${fileName}": ${fileList}. Please be more specific.`,
          executionTime: 0,
          confidence: confidenceScore.overall,
          actionTaken: 'multiple_matches',
          data: {
            matches: matchingFiles.map(f => ({
              path: f.relativePath,
              fullPath: f.fullPath
            }))
          },
          suggestions: matchingFiles.slice(0, 3).map(f => `Open "${f.relativePath}"`)
        };
      }

      // Open the file
      const fileToOpen = matchingFiles[0];
      await shell.openPath(fileToOpen.fullPath);

      return {
        success: true,
        message: `Opened file "${fileToOpen.relativePath}" in project "${targetProject.name}".`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'open_file',
        data: {
          file: {
            path: fileToOpen.relativePath,
            fullPath: fileToOpen.fullPath,
            type: fileToOpen.type,
            language: fileToOpen.language,
            size: fileToOpen.size
          },
          project: {
            id: targetProject.id,
            name: targetProject.name
          }
        },
        suggestions: [
          "Show file content",
          "Find related files",
          "Show file history"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to open file "${fileName}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'open_failed',
        suggestions: [
          "Check if file still exists",
          "Try opening project first",
          "Refresh project files"
        ]
      };
    }
  }

  /**
   * Handle "show recent files" command
   */
  private async handleShowRecentFiles(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    // Extract time period from entities
    const timePeriod = this.extractTimePeriod(entities);
    const targetProjects = projectMatches.length > 0 ? 
      projectMatches.slice(0, 3).map(m => m.project) : 
      await this.getAllProjects();

    if (targetProjects.length === 0) {
      return {
        success: false,
        message: "No projects found to check for recent files.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_projects',
        suggestions: [
          "Scan directories for projects",
          "Specify a project name",
          "List your projects"
        ]
      };
    }

    // Get recent files from projects
    const recentFiles: Array<{file: ProjectFile, project: Project}> = [];
    const cutoffTime = Date.now() - timePeriod.milliseconds;

    for (const project of targetProjects) {
      try {
        const projectFiles = await this.getProjectFiles(project.id);
        const recentProjectFiles = projectFiles
          .filter(f => f.lastModified.getTime() > cutoffTime)
          .map(f => ({ file: f, project }));
        
        recentFiles.push(...recentProjectFiles);
      } catch (error) {
        console.error(`Error getting files from project ${project.name}:`, error);
      }
    }

    // Sort by modification time
    recentFiles.sort((a, b) => b.file.lastModified.getTime() - a.file.lastModified.getTime());
    const limitedFiles = recentFiles.slice(0, 15);

    if (limitedFiles.length === 0) {
      return {
        success: false,
        message: `No files modified in the ${timePeriod.description} in ${targetProjects.length} project(s).`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'no_recent_files',
        suggestions: [
          "Try a longer time period",
          "Check if projects are active",
          "Scan projects for updates"
        ]
      };
    }

    // Format response
    const fileList = limitedFiles.slice(0, 5).map(item => 
      `"${item.file.relativePath}" in ${item.project.name}`
    ).join(', ');

    const message = `Found ${recentFiles.length} files modified in the ${timePeriod.description}: ${fileList}`;

    return {
      success: true,
      message,
      executionTime: 0,
      confidence: confidenceScore.overall,
      actionTaken: 'show_recent_files',
      data: {
        timePeriod,
        files: limitedFiles.map(item => ({
          file: {
            path: item.file.relativePath,
            fullPath: item.file.fullPath,
            type: item.file.type,
            language: item.file.language,
            lastModified: item.file.lastModified,
            size: item.file.size
          },
          project: {
            id: item.project.id,
            name: item.project.name
          }
        })),
        totalFound: recentFiles.length,
        projectsChecked: targetProjects.length
      },
      suggestions: [
        `Open "${limitedFiles[0].file.relativePath}"`,
        "Show changes in these files",
        "Analyze recent activity"
      ]
    };
  }

  /**
   * Handle "show changes" command
   */
  private async handleShowChanges(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    const timePeriod = this.extractTimePeriod(entities);
    const targetProject = projectMatches.length > 0 ? projectMatches[0].project : null;

    if (!targetProject) {
      return {
        success: false,
        message: "Please specify which project to analyze for changes.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_project_specified',
        suggestions: [
          "Specify a project name",
          "List your projects first",
          "Try 'show changes in React project'"
        ]
      };
    }

    try {
      // Analyze changes in the project
      const changeAnalysis = await this.analyzeProjectChanges(targetProject, timePeriod);

      if (changeAnalysis.summary.totalChanges === 0) {
        return {
          success: false,
          message: `No changes found in project "${targetProject.name}" in the ${timePeriod.description}.`,
          executionTime: 0,
          confidence: confidenceScore.overall,
          actionTaken: 'no_changes',
          suggestions: [
            "Try a longer time period",
            "Check if project is active",
            "Show recent files instead"
          ]
        };
      }

      // Format change summary
      const summary = changeAnalysis.summary;
      const message = `Found ${summary.totalChanges} changes in "${targetProject.name}" over the ${timePeriod.description}. ` +
        `${changeAnalysis.modifiedFiles.length} files modified, ${changeAnalysis.addedFiles.length} files added.`;

      return {
        success: true,
        message,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'show_changes',
        data: {
          project: {
            id: targetProject.id,
            name: targetProject.name
          },
          changeAnalysis: {
            summary,
            modifiedFiles: changeAnalysis.modifiedFiles.slice(0, 10).map(change => ({
              path: change.file.relativePath,
              changeType: change.changeType,
              lastModified: change.lastModified,
              description: change.changeDescription
            })),
            addedFiles: changeAnalysis.addedFiles.slice(0, 5).map(f => ({
              path: f.relativePath,
              type: f.type,
              size: f.size
            })),
            timeRange: changeAnalysis.timeRange
          }
        },
        suggestions: [
          "Show details of specific changes",
          "Open recently modified files",
          "Analyze change patterns"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to analyze changes in project "${targetProject.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'analysis_failed',
        suggestions: [
          "Check project accessibility",
          "Try refreshing project data",
          "Show recent files instead"
        ]
      };
    }
  }

  /**
   * Handle "list dependencies" command
   */
  private async handleListDependencies(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    const targetProject = projectMatches.length > 0 ? projectMatches[0].project : null;

    if (!targetProject) {
      return {
        success: false,
        message: "Please specify which project to list dependencies for.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_project_specified',
        suggestions: [
          "Specify a project name",
          "Try 'list dependencies for React project'",
          "Open a project first"
        ]
      };
    }

    try {
      // Get project dependencies
      const dependencies = targetProject.dependencies || [];
      
      if (dependencies.length === 0) {
        return {
          success: false,
          message: `No dependencies found for project "${targetProject.name}". The project may not have been analyzed yet.`,
          executionTime: 0,
          confidence: confidenceScore.overall,
          actionTaken: 'no_dependencies',
          suggestions: [
            "Scan the project first",
            "Check if it's a valid project",
            "Try analyzing the project"
          ]
        };
      }

      // Analyze dependencies
      const dependencyAnalysis = await this.analyzeDependencies(dependencies);
      
      // Filter dependencies by type if specified
      const depType = entities.find(e => e.value?.toLowerCase().includes('dev'))?.value;
      let filteredDeps = dependencies;
      
      if (depType?.toLowerCase().includes('dev')) {
        filteredDeps = dependencies.filter(d => d.isDev);
      } else if (depType?.toLowerCase().includes('prod')) {
        filteredDeps = dependencies.filter(d => !d.isDev);
      }

      // Format response
      const depNames = filteredDeps.slice(0, 10).map(d => 
        `${d.name}@${d.version}${d.isDev ? ' (dev)' : ''}`
      ).join(', ');

      const message = `Project "${targetProject.name}" has ${filteredDeps.length} dependencies: ${depNames}`;

      return {
        success: true,
        message,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'list_dependencies',
        data: {
          project: {
            id: targetProject.id,
            name: targetProject.name,
            type: targetProject.type
          },
          dependencies: filteredDeps.map(d => ({
            name: d.name,
            version: d.version,
            type: d.type,
            isDev: d.isDev,
            isOutdated: d.isOutdated,
            description: d.description
          })),
          summary: dependencyAnalysis.summary,
          totalCount: dependencies.length,
          filteredCount: filteredDeps.length
        },
        suggestions: [
          "Check for outdated dependencies",
          "Show dependency details",
          "Analyze security vulnerabilities"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to list dependencies for project "${targetProject.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'list_failed',
        suggestions: [
          "Try rescanning the project",
          "Check project structure",
          "Analyze project first"
        ]
      };
    }
  }

  // Helper methods and placeholder implementations
  private extractSearchCriteria(entities: Entity[]): any {
    const criteria: any = {};
    
    for (const entity of entities) {
      switch (entity.type) {
        case 'file_name':
          criteria.fileName = entity.value;
          break;
        case 'technology':
          criteria.extension = this.technologyToExtension(entity.value);
          break;
      }
    }
    
    return criteria;
  }

  private formatSearchCriteria(criteria: any): string {
    const parts = [];
    if (criteria.fileName) parts.push(`"${criteria.fileName}"`);
    if (criteria.extension) parts.push(`${criteria.extension} files`);
    if (criteria.content) parts.push(`containing "${criteria.content}"`);
    return parts.join(' ') || 'your criteria';
  }

  private extractTimePeriod(entities: Entity[]): { milliseconds: number; description: string } {
    // Default to last 7 days
    return { milliseconds: 7 * 24 * 60 * 60 * 1000, description: 'last 7 days' };
  }

  private technologyToExtension(tech: string): string {
    const mapping: Record<string, string> = {
      'javascript': '.js',
      'typescript': '.ts',
      'python': '.py',
      'java': '.java',
      'csharp': '.cs'
    };
    return mapping[tech.toLowerCase()] || '';
  }

  // Placeholder methods that would integrate with actual database/file system
  private async getAllProjects(): Promise<Project[]> { return []; }
  private async getProjectFiles(projectId: string): Promise<ProjectFile[]> { return []; }
  private async searchFiles(files: ProjectFile[], criteria: any): Promise<FileSearchResult[]> { return []; }
  private async analyzeProjectChanges(project: Project, timePeriod: any): Promise<ChangeAnalysis> {
    return {
      modifiedFiles: [],
      addedFiles: [],
      deletedFiles: [],
      summary: { totalChanges: 0, fileTypes: new Map(), mostActiveDirectories: [], changePattern: '' },
      timeRange: { start: new Date(), end: new Date(), description: '' }
    };
  }
  private async analyzeDependencies(dependencies: Dependency[]): Promise<DependencyAnalysis> {
    return {
      dependencies: [],
      summary: { total: 0, outdated: 0, vulnerable: 0, unused: 0, devDependencies: 0, productionDependencies: 0 },
      recommendations: [],
      securityIssues: []
    };
  }
  private async handleFindUsage(entities: Entity[], projectMatches: ProjectMatch[], confidenceScore: ConfidenceScore): Promise<CommandExecutionResult> {
    return { success: false, message: 'Not implemented', executionTime: 0, confidence: 0, actionTaken: 'not_implemented' };
  }
}