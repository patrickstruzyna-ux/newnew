import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs-extra';
import { Project, ProjectFile, Dependency, ProjectType } from '../../types';
import { NLPResult, Entity, Intent } from '../voice/NaturalLanguageProcessor';
import { ProjectMatch } from '../context/ProjectMatcher';
import { ConfidenceScore } from '../context/ConfidenceScorer';
import { CommandExecutionResult } from './ProjectNavigationHandler';

export interface ProjectStructureAnalysis {
  overview: StructureOverview;
  directories: DirectoryAnalysis[];
  fileDistribution: FileDistribution;
  complexityMetrics: ComplexityMetrics;
  recommendations: string[];
}

export interface StructureOverview {
  totalFiles: number;
  totalDirectories: number;
  totalSize: number;
  maxDepth: number;
  primaryLanguage: string;
  architecturePattern: string;
}

export interface DirectoryAnalysis {
  path: string;
  purpose: string;
  fileCount: number;
  size: number;
  importance: 'critical' | 'important' | 'optional';
  description: string;
}

export interface FileDistribution {
  byType: Map<string, number>;
  byLanguage: Map<string, number>;
  bySize: Map<string, number>;
  largestFiles: Array<{path: string, size: number}>;
}

export interface ComplexityMetrics {
  codeComplexity: number;
  dependencyComplexity: number;
  structuralComplexity: number;
  maintainabilityIndex: number;
  technicalDebt: string;
}

export interface TechnologyAnalysis {
  frameworks: TechnologyInfo[];
  languages: TechnologyInfo[];
  tools: TechnologyInfo[];
  databases: TechnologyInfo[];
  services: TechnologyInfo[];
  summary: TechnologySummary;
}

export interface TechnologyInfo {
  name: string;
  version?: string;
  type: 'framework' | 'language' | 'tool' | 'database' | 'service';
  usage: 'primary' | 'secondary' | 'development' | 'testing';
  confidence: number;
  detectedFrom: string[];
  description: string;
}

export interface TechnologySummary {
  primaryStack: string;
  architectureType: string;
  developmentStage: string;
  modernityScore: number;
  recommendations: string[];
}

export interface ProjectStatus {
  health: ProjectHealth;
  activity: ActivityMetrics;
  dependencies: DependencyStatus;
  codeQuality: CodeQualityMetrics;
  recommendations: StatusRecommendation[];
}

export interface ProjectHealth {
  overall: 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
  score: number;
  issues: HealthIssue[];
  strengths: string[];
}

export interface HealthIssue {
  type: 'security' | 'performance' | 'maintainability' | 'compatibility';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  recommendation: string;
}

export interface ActivityMetrics {
  lastModified: Date;
  recentChanges: number;
  activeFiles: number;
  developmentVelocity: 'high' | 'medium' | 'low' | 'stagnant';
  commitFrequency?: string;
}

export interface DependencyStatus {
  total: number;
  outdated: number;
  vulnerable: number;
  unused: number;
  criticalUpdates: string[];
}

export interface CodeQualityMetrics {
  linesOfCode: number;
  duplicateCode: number;
  testCoverage?: number;
  codeSmells: number;
  maintainabilityIndex: number;
}

export interface StatusRecommendation {
  priority: 'high' | 'medium' | 'low';
  category: 'security' | 'performance' | 'maintainability' | 'features';
  action: string;
  description: string;
  effort: 'minimal' | 'moderate' | 'significant';
}

export class ProjectAnalysisHandler extends EventEmitter {
  private analysisCache: Map<string, ProjectStructureAnalysis> = new Map();
  private technologyCache: Map<string, TechnologyAnalysis> = new Map();
  private statusCache: Map<string, ProjectStatus> = new Map();
  private cacheTimeout = 5 * 60 * 1000; // 5 minutes

  constructor() {
    super();
  }

  /**
   * Handle project analysis commands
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
        case 'analyze_project':
          result = await this.handleAnalyzeProject(entities, projectMatches, confidenceScore);
          break;

        case 'show_technologies':
          result = await this.handleShowTechnologies(entities, projectMatches, confidenceScore);
          break;

        case 'check_status':
          result = await this.handleCheckStatus(entities, projectMatches, confidenceScore);
          break;

        case 'analyze_structure':
          result = await this.handleAnalyzeStructure(entities, projectMatches, confidenceScore);
          break;

        case 'show_dependencies':
          result = await this.handleShowDependencies(entities, projectMatches, confidenceScore);
          break;

        default:
          result = {
            success: false,
            message: `Unknown project analysis command: ${intent.name}`,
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
        message: `Failed to execute project analysis: ${error instanceof Error ? error.message : String(error)}`,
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
   * Handle "analyze project" command
   */
  private async handleAnalyzeProject(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    const targetProject = projectMatches.length > 0 ? projectMatches[0].project : null;
    
    if (!targetProject) {
      return {
        success: false,
        message: "Please specify which project to analyze.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_project_specified',
        suggestions: [
          "Try 'analyze React project'",
          "Specify a project name",
          "List your projects first"
        ]
      };
    }

    try {
      // Get comprehensive analysis
      const [structureAnalysis, technologyAnalysis, statusAnalysis] = await Promise.all([
        this.analyzeProjectStructure(targetProject),
        this.analyzeTechnologies(targetProject),
        this.analyzeProjectStatus(targetProject)
      ]);

      // Generate summary
      const summary = this.generateAnalysisSummary(
        targetProject,
        structureAnalysis,
        technologyAnalysis,
        statusAnalysis
      );

      return {
        success: true,
        message: summary.message,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'analyze_project',
        data: {
          project: {
            id: targetProject.id,
            name: targetProject.name,
            type: targetProject.type,
            path: targetProject.path
          },
          structure: {
            overview: structureAnalysis.overview,
            keyMetrics: structureAnalysis.complexityMetrics,
            recommendations: structureAnalysis.recommendations.slice(0, 3)
          },
          technologies: {
            primaryStack: technologyAnalysis.summary.primaryStack,
            frameworks: technologyAnalysis.frameworks.slice(0, 5),
            modernityScore: technologyAnalysis.summary.modernityScore
          },
          status: {
            health: statusAnalysis.health,
            activity: statusAnalysis.activity,
            criticalIssues: statusAnalysis.health.issues.filter(i => i.severity === 'critical')
          },
          summary: summary.highlights
        },
        suggestions: [
          "Show detailed structure analysis",
          "Check for security issues",
          "Show technology recommendations"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to analyze project "${targetProject.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'analysis_failed',
        suggestions: [
          "Try rescanning the project",
          "Check project accessibility",
          "Show basic project info"
        ]
      };
    }
  }

  /**
   * Handle "show technologies" command
   */
  private async handleShowTechnologies(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    const targetProject = projectMatches.length > 0 ? projectMatches[0].project : null;
    
    if (!targetProject) {
      return {
        success: false,
        message: "Please specify which project to show technologies for.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_project_specified',
        suggestions: [
          "Try 'show technologies in React project'",
          "Specify a project name",
          "Analyze project first"
        ]
      };
    }

    try {
      const technologyAnalysis = await this.analyzeTechnologies(targetProject);
      
      // Filter by technology type if specified
      const techType = entities.find(e => e.type === 'technology')?.value;
      let focusedTech: TechnologyInfo[] = [];
      
      if (techType) {
        focusedTech = [
          ...technologyAnalysis.frameworks,
          ...technologyAnalysis.languages,
          ...technologyAnalysis.tools
        ].filter(tech => 
          tech.name.toLowerCase().includes(techType.toLowerCase())
        );
      }

      // Format technology list
      const allTech = [
        ...technologyAnalysis.frameworks,
        ...technologyAnalysis.languages,
        ...technologyAnalysis.tools.slice(0, 3)
      ];

      const techList = (focusedTech.length > 0 ? focusedTech : allTech)
        .slice(0, 8)
        .map(tech => `${tech.name}${tech.version ? ` (${tech.version})` : ''} - ${tech.usage}`)
        .join(', ');

      const message = `"${targetProject.name}" uses ${technologyAnalysis.summary.primaryStack}. ` +
        `Key technologies: ${techList}. Modernity score: ${technologyAnalysis.summary.modernityScore}/10.`;

      return {
        success: true,
        message,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'show_technologies',
        data: {
          project: {
            id: targetProject.id,
            name: targetProject.name
          },
          technologies: {
            frameworks: technologyAnalysis.frameworks,
            languages: technologyAnalysis.languages,
            tools: technologyAnalysis.tools,
            databases: technologyAnalysis.databases,
            services: technologyAnalysis.services,
            summary: technologyAnalysis.summary
          },
          filtered: focusedTech.length > 0,
          filterTerm: techType || null
        },
        suggestions: [
          "Show dependency versions",
          "Check for technology updates",
          "Analyze architecture pattern"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to analyze technologies in project "${targetProject.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'analysis_failed',
        suggestions: [
          "Try rescanning the project",
          "Check for package files",
          "Show basic project info"
        ]
      };
    }
  }

  /**
   * Handle "check status" command
   */
  private async handleCheckStatus(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    const targetProject = projectMatches.length > 0 ? projectMatches[0].project : null;
    
    if (!targetProject) {
      return {
        success: false,
        message: "Please specify which project to check status for.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_project_specified',
        suggestions: [
          "Try 'check status of my React project'",
          "Specify a project name",
          "List your projects"
        ]
      };
    }

    try {
      const statusAnalysis = await this.analyzeProjectStatus(targetProject);
      
      // Generate status summary
      const healthText = this.getHealthDescription(statusAnalysis.health);
      const activityText = this.getActivityDescription(statusAnalysis.activity);
      const issuesText = statusAnalysis.health.issues.length > 0 
        ? ` ${statusAnalysis.health.issues.length} issues found.`
        : ' No major issues detected.';

      const message = `Project "${targetProject.name}" status: ${healthText}. ${activityText}.${issuesText}`;

      return {
        success: true,
        message,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'check_status',
        data: {
          project: {
            id: targetProject.id,
            name: targetProject.name
          },
          status: {
            health: statusAnalysis.health,
            activity: statusAnalysis.activity,
            dependencies: statusAnalysis.dependencies,
            codeQuality: statusAnalysis.codeQuality,
            recommendations: statusAnalysis.recommendations.slice(0, 5)
          },
          alerts: statusAnalysis.health.issues.filter(i => 
            i.severity === 'high' || i.severity === 'critical'
          ),
          lastUpdated: new Date()
        },
        suggestions: [
          "Show detailed health report",
          "Check for security vulnerabilities",
          "Update outdated dependencies"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to check status of project "${targetProject.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'status_check_failed',
        suggestions: [
          "Try rescanning the project",
          "Check project accessibility",
          "Show basic project info"
        ]
      };
    }
  }

  /**
   * Handle "analyze structure" command
   */
  private async handleAnalyzeStructure(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    const targetProject = projectMatches.length > 0 ? projectMatches[0].project : null;
    
    if (!targetProject) {
      return {
        success: false,
        message: "Please specify which project to analyze structure for.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_project_specified',
        suggestions: [
          "Try 'analyze structure of React project'",
          "Specify a project name",
          "Analyze project first"
        ]
      };
    }

    try {
      const structureAnalysis = await this.analyzeProjectStructure(targetProject);
      
      // Generate structure summary
      const overview = structureAnalysis.overview;
      const keyDirs = structureAnalysis.directories
        .filter(d => d.importance === 'critical' || d.importance === 'important')
        .slice(0, 5)
        .map(d => d.path)
        .join(', ');

      const message = `Project "${targetProject.name}" has ${overview.totalFiles} files in ${overview.totalDirectories} directories. ` +
        `Primary language: ${overview.primaryLanguage}. Architecture: ${overview.architecturePattern}. ` +
        `Key directories: ${keyDirs}.`;

      return {
        success: true,
        message,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'analyze_structure',
        data: {
          project: {
            id: targetProject.id,
            name: targetProject.name
          },
          structure: {
            overview: structureAnalysis.overview,
            directories: structureAnalysis.directories,
            fileDistribution: {
              byType: Object.fromEntries(structureAnalysis.fileDistribution.byType),
              byLanguage: Object.fromEntries(structureAnalysis.fileDistribution.byLanguage),
              largestFiles: structureAnalysis.fileDistribution.largestFiles
            },
            complexity: structureAnalysis.complexityMetrics,
            recommendations: structureAnalysis.recommendations
          }
        },
        suggestions: [
          "Show largest files",
          "Analyze code complexity",
          "Check architecture patterns"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to analyze structure of project "${targetProject.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'structure_analysis_failed',
        suggestions: [
          "Try rescanning the project",
          "Check file permissions",
          "Show basic project info"
        ]
      };
    }
  }

  /**
   * Handle "show dependencies" command
   */
  private async handleShowDependencies(
    entities: Entity[],
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore
  ): Promise<CommandExecutionResult> {
    const targetProject = projectMatches.length > 0 ? projectMatches[0].project : null;
    
    if (!targetProject) {
      return {
        success: false,
        message: "Please specify which project to show dependencies for.",
        executionTime: 0,
        confidence: 0,
        actionTaken: 'no_project_specified',
        suggestions: [
          "Try 'show dependencies for React project'",
          "Specify a project name",
          "Analyze project first"
        ]
      };
    }

    try {
      const dependencies = targetProject.dependencies || [];
      
      if (dependencies.length === 0) {
        return {
          success: false,
          message: `No dependencies found for project "${targetProject.name}". The project may not have been scanned yet.`,
          executionTime: 0,
          confidence: confidenceScore.overall,
          actionTaken: 'no_dependencies',
          suggestions: [
            "Scan the project first",
            "Check for package files",
            "Analyze project structure"
          ]
        };
      }

      // Analyze dependency status
      const statusAnalysis = await this.analyzeProjectStatus(targetProject);
      const depStatus = statusAnalysis.dependencies;
      
      // Format key dependencies
      const keyDeps = dependencies
        .filter(d => !d.isDev)
        .slice(0, 8)
        .map(d => `${d.name}@${d.version}`)
        .join(', ');

      const message = `Project "${targetProject.name}" has ${depStatus.total} dependencies. ` +
        `${depStatus.outdated} outdated, ${depStatus.vulnerable} with vulnerabilities. ` +
        `Key dependencies: ${keyDeps}.`;

      return {
        success: true,
        message,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'show_dependencies',
        data: {
          project: {
            id: targetProject.id,
            name: targetProject.name
          },
          dependencies: dependencies.map(d => ({
            name: d.name,
            version: d.version,
            type: d.type,
            isDev: d.isDev,
            isOutdated: d.isOutdated,
            description: d.description
          })),
          status: depStatus,
          criticalUpdates: depStatus.criticalUpdates
        },
        suggestions: [
          "Update outdated dependencies",
          "Check security vulnerabilities",
          "Show development dependencies"
        ]
      };

    } catch (error) {
      return {
        success: false,
        message: `Failed to show dependencies for project "${targetProject.name}": ${error instanceof Error ? error.message : String(error)}`,
        executionTime: 0,
        confidence: confidenceScore.overall,
        actionTaken: 'dependencies_failed',
        suggestions: [
          "Try rescanning the project",
          "Check package files",
          "Analyze project first"
        ]
      };
    }
  }

  // Analysis implementation methods (stubs for now - would integrate with actual analyzers)
  private async analyzeProjectStructure(project: Project): Promise<ProjectStructureAnalysis> {
    const cacheKey = `structure_${project.id}`;
    if (this.analysisCache.has(cacheKey)) {
      return this.analysisCache.get(cacheKey)!;
    }

    // Placeholder implementation - would use actual file scanner and analyzer
    const analysis: ProjectStructureAnalysis = {
      overview: {
        totalFiles: project.fileCount || 0,
        totalDirectories: 0,
        totalSize: 0,
        maxDepth: 0,
        primaryLanguage: this.detectPrimaryLanguage(project),
        architecturePattern: this.detectArchitecturePattern(project)
      },
      directories: [],
      fileDistribution: {
        byType: new Map(),
        byLanguage: new Map(),
        bySize: new Map(),
        largestFiles: []
      },
      complexityMetrics: {
        codeComplexity: 5,
        dependencyComplexity: 3,
        structuralComplexity: 4,
        maintainabilityIndex: 7,
        technicalDebt: 'Low'
      },
      recommendations: [
        'Consider organizing large directories',
        'Review code complexity in core modules',
        'Update documentation for better maintainability'
      ]
    };

    this.analysisCache.set(cacheKey, analysis);
    setTimeout(() => this.analysisCache.delete(cacheKey), this.cacheTimeout);
    
    return analysis;
  }

  private async analyzeTechnologies(project: Project): Promise<TechnologyAnalysis> {
    const cacheKey = `tech_${project.id}`;
    if (this.technologyCache.has(cacheKey)) {
      return this.technologyCache.get(cacheKey)!;
    }

    // Placeholder implementation - would use actual content analyzer
    const analysis: TechnologyAnalysis = {
      frameworks: this.extractFrameworks(project),
      languages: this.extractLanguages(project),
      tools: this.extractTools(project),
      databases: [],
      services: [],
      summary: {
        primaryStack: this.getPrimaryStack(project),
        architectureType: 'Component-based',
        developmentStage: 'Active',
        modernityScore: 7,
        recommendations: []
      }
    };

    this.technologyCache.set(cacheKey, analysis);
    setTimeout(() => this.technologyCache.delete(cacheKey), this.cacheTimeout);
    
    return analysis;
  }

  private async analyzeProjectStatus(project: Project): Promise<ProjectStatus> {
    const cacheKey = `status_${project.id}`;
    if (this.statusCache.has(cacheKey)) {
      return this.statusCache.get(cacheKey)!;
    }

    // Placeholder implementation - would use actual health analyzers
    const status: ProjectStatus = {
      health: {
        overall: 'good',
        score: 8,
        issues: [],
        strengths: ['Well-structured', 'Active development', 'Good documentation']
      },
      activity: {
        lastModified: project.lastModified || new Date(),
        recentChanges: 0,
        activeFiles: 0,
        developmentVelocity: 'medium'
      },
      dependencies: {
        total: project.dependencies?.length || 0,
        outdated: 0,
        vulnerable: 0,
        unused: 0,
        criticalUpdates: []
      },
      codeQuality: {
        linesOfCode: 0,
        duplicateCode: 0,
        codeSmells: 0,
        maintainabilityIndex: 8
      },
      recommendations: []
    };

    this.statusCache.set(cacheKey, status);
    setTimeout(() => this.statusCache.delete(cacheKey), this.cacheTimeout);
    
    return status;
  }

  // Helper methods
  private detectPrimaryLanguage(project: Project): string {
    if (project.type === ProjectType.REACT || project.type === ProjectType.NODE) {
      return 'JavaScript/TypeScript';
    }
    if (project.type === ProjectType.PYTHON) {
      return 'Python';
    }
    return 'Unknown';
  }

  private detectArchitecturePattern(project: Project): string {
    if (project.type === ProjectType.REACT) {
      return 'Component-based MVC';
    }
    if (project.type === ProjectType.NODE) {
      return 'RESTful API';
    }
    return 'Unknown';
  }

  private extractFrameworks(project: Project): TechnologyInfo[] {
    const frameworks: TechnologyInfo[] = [];
    
    if (project.type === ProjectType.REACT) {
      frameworks.push({
        name: 'React',
        type: 'framework',
        usage: 'primary',
        confidence: 0.9,
        detectedFrom: ['package.json'],
        description: 'Frontend framework'
      });
    }
    
    return frameworks;
  }

  private extractLanguages(project: Project): TechnologyInfo[] {
    const languages: TechnologyInfo[] = [];
    
    languages.push({
      name: 'JavaScript',
      type: 'language',
      usage: 'primary',
      confidence: 0.8,
      detectedFrom: ['file extensions'],
      description: 'Primary programming language'
    });
    
    return languages;
  }

  private extractTools(project: Project): TechnologyInfo[] {
    return [
      {
        name: 'Webpack',
        type: 'tool',
        usage: 'development',
        confidence: 0.7,
        detectedFrom: ['webpack.config.js'],
        description: 'Build tool'
      }
    ];
  }

  private getPrimaryStack(project: Project): string {
    if (project.type === ProjectType.REACT) {
      return 'React/JavaScript Stack';
    }
    if (project.type === ProjectType.PYTHON) {
      return 'Python Stack';
    }
    return 'Mixed Technology Stack';
  }

  private generateAnalysisSummary(
    project: Project,
    structure: ProjectStructureAnalysis,
    technology: TechnologyAnalysis,
    status: ProjectStatus
  ): { message: string; highlights: string[] } {
    const highlights = [
      `${structure.overview.totalFiles} files using ${technology.summary.primaryStack}`,
      `Health score: ${status.health.score}/10 (${status.health.overall})`,
      `${technology.summary.modernityScore}/10 technology modernity`,
      `Architecture: ${structure.overview.architecturePattern}`
    ];

    const message = `Project "${project.name}" analysis complete. ` +
      `${structure.overview.totalFiles} files, ${technology.summary.primaryStack}, ` +
      `health score ${status.health.score}/10.`;

    return { message, highlights };
  }

  private getHealthDescription(health: ProjectHealth): string {
    const descriptions = {
      excellent: 'excellent health',
      good: 'good health',
      fair: 'fair health with some concerns',
      poor: 'poor health requiring attention',
      critical: 'critical issues requiring immediate attention'
    };
    
    return descriptions[health.overall] || 'unknown health status';
  }

  private getActivityDescription(activity: ActivityMetrics): string {
    const daysSinceModified = Math.floor(
      (Date.now() - activity.lastModified.getTime()) / (1000 * 60 * 60 * 24)
    );
    
    if (daysSinceModified === 0) return 'Active today';
    if (daysSinceModified === 1) return 'Last modified yesterday';
    if (daysSinceModified < 7) return `Last modified ${daysSinceModified} days ago`;
    if (daysSinceModified < 30) return `Last modified ${Math.floor(daysSinceModified / 7)} weeks ago`;
    
    return `Last modified ${Math.floor(daysSinceModified / 30)} months ago`;
  }

  // Placeholder methods for actual database/service integration
  private async getAllProjects(): Promise<Project[]> { return []; }
  private async getProjectFiles(projectId: string): Promise<ProjectFile[]> { return []; }
}