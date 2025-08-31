import { EventEmitter } from 'events';
import { shell } from 'electron';
import * as path from 'path';
import { Project } from '../../types';
import { NLPResult, Entity, Intent } from '../voice/NaturalLanguageProcessor';
import { ProjectMatch } from '../context/ProjectMatcher';
import { ConfidenceScore } from '../context/ConfidenceScorer';

export interface CommandExecutionResult {
  success: boolean;
  message: string;
  data?: any;
  executionTime: number;
  confidence: number;
  actionTaken: string;
  suggestions?: string[];
}

export interface NavigationOptions {
  openInEditor: boolean;
  preferredEditor: string;
  showInExplorer: boolean;
  focusWindow: boolean;
  confirmRiskyActions: boolean;
}

export class ProjectNavigationHandler extends EventEmitter {
  private options: NavigationOptions;
  private executionHistory: Map<string, number> = new Map();

  constructor(options: Partial<NavigationOptions> = {}) {
    super();
    
    this.options = {
      openInEditor: true,
      preferredEditor: 'code', // VS Code by default
      showInExplorer: false,
      focusWindow: true,
      confirmRiskyActions: true,
      ...options
    };
  }

  /**
   * Handle project navigation commands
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
        case 'open_project':
          result = await this.handleOpenProject(entities, projectMatches, confidenceScore);
          break;
          
        case 'list_projects':
          result = await this.handleListProjects(entities, projectMatches, confidenceScore);
          break;
          
        case 'find_project':
          result = await this.handleFindProject(entities, projectMatches, confidenceScore);
          break;
          
        case 'show_project':
          result = await this.handleShowProject(entities, projectMatches, confidenceScore);
          break;
          
        case 'switch_project':
          result = await this.handleSwitchProject(entities, projectMatches, confidenceScore);
          break;
          
        default:
          result = {
            success: false,
            message: `Unknown project navigation command: ${intent.name}`,
            executionTime: Date.now() - startTime,
            confidence: 0,
            actionTaken: 'error'
          };
      }

      // Record execution for learning
      this.recordExecution(intent.name, result.success);
      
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
        message: `Failed to execute command: ${error instanceof Error ? error.message : String(error)}`,
        executionTime: Date.now() - startTime,
        confidence: 0,
        actionTaken: 'error'
      };

      this.emit('commandError', {
        intent: intent.name,
        error: error instanceof Error ? error.message : String(error),
        entities
      });

      return errorResult;
    }
  }

  /**
   * Handle "open project" command
   */
  private async handleOpenProject(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    // Check if we have a clear project match
    if (projectMatches.length === 0) {
      return {
        success: false,
        message: "I couldn't find any matching projects. Could you be more specific?",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_match',
        suggestions: [
          "Try saying the full project name",
          "List your projects first to see what's available",
          "Check if the project has been scanned"
        ]
      };
    }

    const topMatch = projectMatches[0];
    
    // If confidence is low, ask for confirmation
    if (confidenceScore.overall < 0.75 && this.options.confirmRiskyActions) {
      if (projectMatches.length > 1) {
        return {
          success: false,
          message: `I found ${projectMatches.length} possible matches. Did you mean "${topMatch.project.name}"?`,
          executionTime: 0,
          confidence: confidenceScore.overall,
          actionTaken: 'clarification_needed',
          data: {
            matches: projectMatches.slice(0, 3).map(m => ({
              name: m.project.name,
              confidence: m.confidence,
              path: m.project.path
            }))
          },
          suggestions: projectMatches.slice(0, 3).map(m => `Open "${m.project.name}"`)
        };
      }
    }

    // Execute the open command
    try {
      await this.openProject(topMatch.project);
      
      return {
        success: true,
        message: `Opened project "${topMatch.project.name}"`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'open_project',
        data: {
          project: {
            id: topMatch.project.id,
            name: topMatch.project.name,
            path: topMatch.project.path,
            type: topMatch.project.type
          },
          matchConfidence: topMatch.confidence,
          matchReasons: topMatch.matchReasons.map(r => r.explanation)
        }
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to open project "${topMatch.project.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'open_failed',
        suggestions: [
          "Check if the project path still exists",
          "Try opening the project manually",
          "Rescan your projects to update paths"
        ]
      };
    }
  }

  /**
   * Handle "list projects" command
   */
  private async handleListProjects(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    // Extract filter criteria from entities
    const filters = this.extractProjectFilters(entities);
    
    // Apply filters to project matches or get all projects
    let projects = projectMatches.length > 0 ? 
      projectMatches.map(m => m.project) : 
      await this.getAllProjects();

    // Apply entity-based filters
    if (filters.technology) {
      projects = projects.filter(p => 
        p.technologies?.some(tech => 
          tech.toLowerCase().includes(filters.technology!.toLowerCase())
        )
      );
    }

    if (filters.type) {
      projects = projects.filter(p => 
        p.type.toLowerCase().includes(filters.type!.toLowerCase())
      );
    }

    if (filters.recent) {
      const recentThreshold = Date.now() - (7 * 24 * 60 * 60 * 1000); // 7 days
      projects = projects.filter(p => 
        p.lastModified.getTime() > recentThreshold
      );
    }

    // Sort projects by relevance or recency
    projects.sort((a, b) => b.lastModified.getTime() - a.lastModified.getTime());

    // Limit results for voice response
    const displayLimit = 10;
    const displayProjects = projects.slice(0, displayLimit);

    let message: string;
    if (projects.length === 0) {
      message = filters.technology || filters.type ? 
        `No projects found matching your criteria.` :
        `No projects found. Try scanning your directories first.`;
    } else if (projects.length === 1) {
      message = `Found 1 project: "${projects[0].name}"`;
    } else {
      const projectNames = displayProjects.map(p => p.name).join(', ');
      message = projects.length <= displayLimit ?
        `Found ${projects.length} projects: ${projectNames}` :
        `Found ${projects.length} projects. Here are the ${displayLimit} most recent: ${projectNames}`;
    }

    return {
      success: true,
      message,
      executionTime: 0,
      confidence: confidenceScore.overall,
      actionTaken: 'list_projects',
      data: {
        projects: displayProjects.map(p => ({
          id: p.id,
          name: p.name,
          type: p.type,
          path: p.path,
          lastModified: p.lastModified,
          technologies: p.technologies,
          fileCount: p.fileCount
        })),
        totalCount: projects.length,
        filters
      },
      suggestions: projects.length > 0 ? [
        `Open "${displayProjects[0].name}"`,
        "Show me more details about any project",
        "Filter by specific technology"
      ] : [
        "Scan directories for projects",
        "Check your project directories",
        "Add projects manually"
      ]
    };
  }

  /**
   * Handle "find project" command
   */
  private async handleFindProject(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    if (projectMatches.length === 0) {
      const searchTerm = entities.find(e => e.type === 'project_name')?.value || 'specified criteria';
      
      return {
        success: false,
        message: `No projects found matching "${searchTerm}". Try different search terms.`,
        executionTime: 0,
        confidence: 0,
        actionTaken: 'search_no_results',
        suggestions: [
          "Try partial project names",
          "Search by technology (e.g., 'React projects')",
          "List all projects to see what's available"
        ]
      };
    }

    const searchTerm = entities.find(e => e.type === 'project_name')?.value || 'your search';
    const topMatches = projectMatches.slice(0, 5);

    let message: string;
    if (projectMatches.length === 1) {
      message = `Found project "${topMatches[0].project.name}" matching "${searchTerm}"`;
    } else {
      const projectNames = topMatches.map(m => 
        `"${m.project.name}" (${Math.round(m.confidence * 100)}% match)`
      ).join(', ');
      message = `Found ${projectMatches.length} projects matching "${searchTerm}": ${projectNames}`;
    }

    return {
      success: true,
      message,
      executionTime: 0,
      confidence: confidenceScore.overall,
      actionTaken: 'find_projects',
      data: {
        searchTerm,
        matches: topMatches.map(m => ({
          project: {
            id: m.project.id,
            name: m.project.name,
            path: m.project.path,
            type: m.project.type
          },
          confidence: m.confidence,
          matchReasons: m.matchReasons.map(r => r.explanation)
        })),
        totalMatches: projectMatches.length
      },
      suggestions: [
        `Open "${topMatches[0].project.name}"`,
        "Show more details about any project",
        "Refine your search criteria"
      ]
    };
  }

  /**
   * Handle "show project" command
   */
  private async handleShowProject(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    if (projectMatches.length === 0) {
      return {
        success: false,
        message: "I couldn't find the project you want to show. Please specify which project.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_match',
        suggestions: [
          "Try the exact project name",
          "List your projects first",
          "Use 'find project' to search"
        ]
      };
    }

    const project = projectMatches[0].project;

    try {
      // Show project in file explorer
      if (this.options.showInExplorer) {
        await shell.showItemInFolder(project.path);
      }

      // Prepare detailed project information
      const projectInfo = {
        name: project.name,
        path: project.path,
        type: project.type,
        lastModified: project.lastModified.toLocaleDateString(),
        fileCount: project.fileCount || 0,
        size: this.formatFileSize(project.totalSize || 0),
        technologies: project.technologies || [],
        dependencies: project.dependencies?.slice(0, 5).map(d => d.name) || [],
        description: project.description || 'No description available'
      };

      const techList = projectInfo.technologies.length > 0 ? 
        projectInfo.technologies.join(', ') : 'None detected';

      const message = `Project "${project.name}" is a ${project.type} project ` +
        `with ${projectInfo.fileCount} files. Technologies: ${techList}. ` +
        `Last modified: ${projectInfo.lastModified}.`;

      return {
        success: true,
        message,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'show_project',
        data: {
          project: projectInfo,
          matchConfidence: projectMatches[0].confidence,
          showedInExplorer: this.options.showInExplorer
        },
        suggestions: [
          `Open "${project.name}"`,
          "Show project dependencies",
          "Analyze project structure"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to show project "${project.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'show_failed',
        suggestions: [
          "Check if the project path exists",
          "Try opening the project instead",
          "Update project information"
        ]
      };
    }
  }

  /**
   * Handle "switch project" command
   */
  private async handleSwitchProject(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    if (projectMatches.length === 0) {
      return {
        success: false,
        message: "I couldn't find the project you want to switch to. Please specify which project.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_match',
        suggestions: [
          "List available projects first",
          "Use the exact project name",
          "Find the project by technology"
        ]
      };
    }

    const targetProject = projectMatches[0].project;

    try {
      // Switch to project (open and focus)
      await this.openProject(targetProject);
      
      // Focus the application window if option is enabled
      if (this.options.focusWindow) {
        // Implementation would depend on the specific editor/IDE integration
        await this.focusProject(targetProject);
      }

      return {
        success: true,
        message: `Switched to project "${targetProject.name}"`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'switch_project',
        data: {
          project: {
            id: targetProject.id,
            name: targetProject.name,
            path: targetProject.path,
            type: targetProject.type
          },
          matchConfidence: projectMatches[0].confidence
        },
        suggestions: [
          "Show project details",
          "Find files in this project",
          "Analyze project dependencies"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to switch to project "${targetProject.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'switch_failed',
        suggestions: [
          "Try opening the project manually",
          "Check project path accessibility",
          "Update project configuration"
        ]
      };
    }
  }

  /**
   * Open project in preferred editor
   */
  private async openProject(project: Project): Promise<void> {
    if (!this.options.openInEditor) {
      await shell.showItemInFolder(project.path);
      return;
    }

    // Try to open in preferred editor
    try {
      const { spawn } = require('child_process');
      
      switch (this.options.preferredEditor) {
        case 'code':
          // Open in VS Code
          spawn('code', [project.path], { detached: true });
          break;
          
        case 'atom':
          spawn('atom', [project.path], { detached: true });
          break;
          
        case 'subl':
          spawn('subl', [project.path], { detached: true });
          break;
          
        default:
          // Fallback to system default
          await shell.openPath(project.path);
      }
    } catch (error) {
      // Fallback to showing in file explorer
      await shell.showItemInFolder(project.path);
    }
  }

  /**
   * Focus project window (editor-specific implementation)
   */
  private async focusProject(project: Project): Promise<void> {
    // This would require editor-specific APIs or system window management
    // Implementation depends on the target editor and platform
    console.log(`Focusing project: ${project.name}`);
  }

  /**
   * Extract project filters from entities
   */
  private extractProjectFilters(entities: Entity[]): ProjectFilters {
    const filters: ProjectFilters = {};

    for (const entity of entities) {
      switch (entity.type) {
        case 'technology':
          filters.technology = entity.value;
          break;
        case 'query_type':
          if (entity.value.toLowerCase().includes('recent')) {
            filters.recent = true;
          }
          break;
      }
    }

    return filters;
  }

  /**
   * Get all projects (placeholder - would integrate with database)
   */
  private async getAllProjects(): Promise<Project[]> {
    // This would integrate with the DatabaseManager
    // For now, return empty array as placeholder
    return [];
  }

  /**
   * Format file size for display
   */
  private formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  /**
   * Record command execution for learning
   */
  private recordExecution(commandName: string, success: boolean): void {
    const key = `${commandName}:${success ? 'success' : 'failure'}`;
    const count = this.executionHistory.get(key) || 0;
    this.executionHistory.set(key, count + 1);
  }

  /**
   * Update navigation options
   */
  updateOptions(newOptions: Partial<NavigationOptions>): void {
    this.options = { ...this.options, ...newOptions };
  }

  /**
   * Get execution statistics
   */
  getExecutionStats(): Map<string, number> {
    return new Map(this.executionHistory);
  }
}

// Supporting interfaces
interface ProjectFilters {
  technology?: string;
  type?: string;
  recent?: boolean;
}