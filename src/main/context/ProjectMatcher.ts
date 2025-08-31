import { EventEmitter } from 'events';
import { Project, ProjectFile } from '../../types';
import { Entity, EntityType } from '../voice/NaturalLanguageProcessor';

export interface ProjectMatch {
  project: Project;
  confidence: number;
  matchReasons: MatchReason[];
  relevanceScore: number;
  contextualFactors: ContextualFactor[];
}

export interface MatchReason {
  type: MatchType;
  value: string;
  weight: number;
  confidence: number;
  explanation: string;
}

export interface ContextualFactor {
  type: ContextType;
  value: any;
  impact: number;
  description: string;
}

export interface MatchingOptions {
  enableSemanticMatching: boolean;
  enableFuzzyMatching: boolean;
  enableContextualBoost: boolean;
  minConfidenceThreshold: number;
  maxResults: number;
  boostRecentlyAccessed: boolean;
  boostByTechnology: boolean;
  boostByActivity: boolean;
}

export enum MatchType {
  EXACT_NAME = 'exact_name',
  PARTIAL_NAME = 'partial_name',
  FUZZY_NAME = 'fuzzy_name',
  TECHNOLOGY = 'technology',
  DEPENDENCY = 'dependency',
  FILE_PATTERN = 'file_pattern',
  DESCRIPTION = 'description',
  PATH_KEYWORD = 'path_keyword',
  SEMANTIC_SIMILARITY = 'semantic_similarity',
  RECENT_ACTIVITY = 'recent_activity'
}

export enum ContextType {
  RECENT_ACCESS = 'recent_access',
  TECHNOLOGY_PREFERENCE = 'technology_preference',
  WORK_PATTERN = 'work_pattern',
  PROJECT_SIZE = 'project_size',
  DEVELOPMENT_STAGE = 'development_stage',
  COLLABORATION = 'collaboration'
}

export class ProjectMatcher extends EventEmitter {
  private projects: Project[] = [];
  private projectIndex: Map<string, Project> = new Map();
  private keywordIndex: Map<string, Set<string>> = new Map();
  private technologyIndex: Map<string, Set<string>> = new Map();
  private dependencyIndex: Map<string, Set<string>> = new Map();
  private recentActivity: Map<string, number> = new Map();
  private userPreferences: Map<string, number> = new Map();
  private semanticCache: Map<string, number[]> = new Map();
  private options: MatchingOptions;

  constructor(options: Partial<MatchingOptions> = {}) {
    super();
    
    this.options = {
      enableSemanticMatching: true,
      enableFuzzyMatching: true,
      enableContextualBoost: true,
      minConfidenceThreshold: 0.3,
      maxResults: 10,
      boostRecentlyAccessed: true,
      boostByTechnology: true,
      boostByActivity: true,
      ...options
    };
  }

  /**
   * Initialize with project data
   */
  async initialize(projects: Project[]): Promise<void> {
    this.projects = projects;
    await this.buildIndices();
    this.emit('initialized', { projectCount: projects.length });
  }

  /**
   * Find matching projects based on entities extracted from voice command
   */
  async findMatches(entities: Entity[], context?: any): Promise<ProjectMatch[]> {
    const startTime = Date.now();
    const matches: ProjectMatch[] = [];

    // Extract relevant search terms from entities
    const searchTerms = this.extractSearchTerms(entities);
    
    // Find matches for each project
    for (const project of this.projects) {
      const match = await this.evaluateProject(project, searchTerms, entities, context);
      
      if (match.confidence >= this.options.minConfidenceThreshold) {
        matches.push(match);
      }
    }

    // Sort by relevance score (combination of confidence and contextual factors)
    matches.sort((a, b) => b.relevanceScore - a.relevanceScore);

    // Limit results
    const limitedMatches = matches.slice(0, this.options.maxResults);

    const processingTime = Date.now() - startTime;
    this.emit('matchesFound', { 
      matches: limitedMatches, 
      totalCandidates: matches.length,
      processingTime 
    });

    return limitedMatches;
  }

  /**
   * Extract search terms from entities
   */
  private extractSearchTerms(entities: Entity[]): SearchTerms {
    const terms: SearchTerms = {
      projectNames: [],
      technologies: [],
      dependencies: [],
      fileNames: [],
      keywords: []
    };

    for (const entity of entities) {
      switch (entity.type) {
        case EntityType.PROJECT_NAME:
          terms.projectNames.push(entity.value);
          break;
        case EntityType.TECHNOLOGY:
          terms.technologies.push(entity.value);
          break;
        case EntityType.DEPENDENCY:
          terms.dependencies.push(entity.value);
          break;
        case EntityType.FILE_NAME:
          terms.fileNames.push(entity.value);
          break;
        default:
          terms.keywords.push(entity.value);
          break;
      }
    }

    return terms;
  }

  /**
   * Evaluate a single project for matching
   */
  private async evaluateProject(
    project: Project,
    searchTerms: SearchTerms,
    entities: Entity[],
    context?: any
  ): Promise<ProjectMatch> {
    const matchReasons: MatchReason[] = [];
    let totalConfidence = 0;
    let weightSum = 0;

    // Name matching
    const nameMatches = this.evaluateNameMatching(project, searchTerms.projectNames);
    matchReasons.push(...nameMatches);

    // Technology matching
    const techMatches = this.evaluateTechnologyMatching(project, searchTerms.technologies);
    matchReasons.push(...techMatches);

    // Dependency matching
    const depMatches = this.evaluateDependencyMatching(project, searchTerms.dependencies);
    matchReasons.push(...depMatches);

    // File pattern matching
    const fileMatches = this.evaluateFilePatternMatching(project, searchTerms.fileNames);
    matchReasons.push(...fileMatches);

    // Keyword matching
    const keywordMatches = this.evaluateKeywordMatching(project, searchTerms.keywords);
    matchReasons.push(...keywordMatches);

    // Semantic matching (if enabled)
    if (this.options.enableSemanticMatching) {
      const semanticMatches = await this.evaluateSemanticMatching(project, entities);
      matchReasons.push(...semanticMatches);
    }

    // Calculate weighted confidence
    for (const reason of matchReasons) {
      totalConfidence += reason.confidence * reason.weight;
      weightSum += reason.weight;
    }

    const baseConfidence = weightSum > 0 ? totalConfidence / weightSum : 0;

    // Apply contextual factors
    const contextualFactors = this.evaluateContextualFactors(project, context);
    const relevanceScore = this.calculateRelevanceScore(baseConfidence, contextualFactors);

    return {
      project,
      confidence: baseConfidence,
      matchReasons,
      relevanceScore,
      contextualFactors
    };
  }

  /**
   * Evaluate name matching
   */
  private evaluateNameMatching(project: Project, projectNames: string[]): MatchReason[] {
    const reasons: MatchReason[] = [];

    for (const searchName of projectNames) {
      const normalizedSearch = this.normalizeString(searchName);
      const normalizedProject = this.normalizeString(project.name);

      // Exact match
      if (normalizedProject === normalizedSearch) {
        reasons.push({
          type: MatchType.EXACT_NAME,
          value: searchName,
          weight: 1.0,
          confidence: 1.0,
          explanation: `Exact match for project name "${searchName}"`
        });
        continue;
      }

      // Partial match
      if (normalizedProject.includes(normalizedSearch) || normalizedSearch.includes(normalizedProject)) {
        const confidence = Math.max(
          normalizedSearch.length / normalizedProject.length,
          normalizedProject.length / normalizedSearch.length
        );
        
        reasons.push({
          type: MatchType.PARTIAL_NAME,
          value: searchName,
          weight: 0.8,
          confidence,
          explanation: `Partial match for project name "${searchName}"`
        });
        continue;
      }

      // Fuzzy matching (if enabled)
      if (this.options.enableFuzzyMatching) {
        const similarity = this.calculateLevenshteinSimilarity(normalizedProject, normalizedSearch);
        if (similarity > 0.6) {
          reasons.push({
            type: MatchType.FUZZY_NAME,
            value: searchName,
            weight: 0.6,
            confidence: similarity,
            explanation: `Fuzzy match for project name "${searchName}" (${Math.round(similarity * 100)}% similar)`
          });
        }
      }
    }

    return reasons;
  }

  /**
   * Evaluate technology matching
   */
  private evaluateTechnologyMatching(project: Project, technologies: string[]): MatchReason[] {
    const reasons: MatchReason[] = [];

    for (const tech of technologies) {
      const normalizedTech = this.normalizeString(tech);
      
      // Check project technologies
      if (project.technologies) {
        for (const projectTech of project.technologies) {
          const normalizedProjectTech = this.normalizeString(projectTech);
          
          if (normalizedProjectTech === normalizedTech || 
              normalizedProjectTech.includes(normalizedTech) ||
              normalizedTech.includes(normalizedProjectTech)) {
            
            reasons.push({
              type: MatchType.TECHNOLOGY,
              value: tech,
              weight: 0.7,
              confidence: 0.9,
              explanation: `Technology match: "${tech}" found in project technologies`
            });
          }
        }
      }

      // Check project type
      if (project.type && this.normalizeString(project.type).includes(normalizedTech)) {
        reasons.push({
          type: MatchType.TECHNOLOGY,
          value: tech,
          weight: 0.6,
          confidence: 0.8,
          explanation: `Technology match: "${tech}" matches project type`
        });
      }
    }

    return reasons;
  }

  /**
   * Evaluate dependency matching
   */
  private evaluateDependencyMatching(project: Project, dependencies: string[]): MatchReason[] {
    const reasons: MatchReason[] = [];

    for (const dep of dependencies) {
      const normalizedDep = this.normalizeString(dep);
      
      if (project.dependencies) {
        for (const projectDep of project.dependencies) {
          const normalizedProjectDep = this.normalizeString(projectDep.name);
          
          if (normalizedProjectDep === normalizedDep || 
              normalizedProjectDep.includes(normalizedDep)) {
            
            reasons.push({
              type: MatchType.DEPENDENCY,
              value: dep,
              weight: 0.6,
              confidence: 0.8,
              explanation: `Dependency match: "${dep}" found in project dependencies`
            });
          }
        }
      }
    }

    return reasons;
  }

  /**
   * Evaluate file pattern matching
   */
  private evaluateFilePatternMatching(project: Project, fileNames: string[]): MatchReason[] {
    const reasons: MatchReason[] = [];

    for (const fileName of fileNames) {
      const normalizedFileName = this.normalizeString(fileName);
      
      // Check if project path contains file pattern
      if (project.path && this.normalizeString(project.path).includes(normalizedFileName)) {
        reasons.push({
          type: MatchType.FILE_PATTERN,
          value: fileName,
          weight: 0.4,
          confidence: 0.6,
          explanation: `File pattern match: "${fileName}" found in project path`
        });
      }
    }

    return reasons;
  }

  /**
   * Evaluate keyword matching
   */
  private evaluateKeywordMatching(project: Project, keywords: string[]): MatchReason[] {
    const reasons: MatchReason[] = [];

    for (const keyword of keywords) {
      const normalizedKeyword = this.normalizeString(keyword);
      
      // Check project description
      if (project.description && this.normalizeString(project.description).includes(normalizedKeyword)) {
        reasons.push({
          type: MatchType.DESCRIPTION,
          value: keyword,
          weight: 0.3,
          confidence: 0.5,
          explanation: `Keyword match: "${keyword}" found in project description`
        });
      }

      // Check project path
      if (project.path && this.normalizeString(project.path).includes(normalizedKeyword)) {
        reasons.push({
          type: MatchType.PATH_KEYWORD,
          value: keyword,
          weight: 0.2,
          confidence: 0.4,
          explanation: `Keyword match: "${keyword}" found in project path`
        });
      }
    }

    return reasons;
  }

  /**
   * Evaluate semantic matching using embeddings
   */
  private async evaluateSemanticMatching(project: Project, entities: Entity[]): Promise<MatchReason[]> {
    const reasons: MatchReason[] = [];

    // Combine entity values for semantic analysis
    const queryText = entities.map(e => e.value).join(' ');
    const projectText = `${project.name} ${project.description || ''} ${project.technologies?.join(' ') || ''}`;

    // For now, use simple text similarity
    // In a full implementation, this would use embeddings from OpenAI
    const similarity = this.calculateTextSimilarity(queryText, projectText);
    
    if (similarity > 0.3) {
      reasons.push({
        type: MatchType.SEMANTIC_SIMILARITY,
        value: queryText,
        weight: 0.5,
        confidence: similarity,
        explanation: `Semantic similarity: ${Math.round(similarity * 100)}% match with project content`
      });
    }

    return reasons;
  }

  /**
   * Evaluate contextual factors
   */
  private evaluateContextualFactors(project: Project, context?: any): ContextualFactor[] {
    const factors: ContextualFactor[] = [];

    // Recent activity boost
    if (this.options.boostRecentlyAccessed) {
      const lastAccessed = this.recentActivity.get(project.id);
      if (lastAccessed) {
        const hoursSinceAccess = (Date.now() - lastAccessed) / (1000 * 60 * 60);
        const recencyBoost = Math.max(0, 1 - (hoursSinceAccess / 24)); // Boost for last 24 hours
        
        factors.push({
          type: ContextType.RECENT_ACCESS,
          value: lastAccessed,
          impact: recencyBoost * 0.3,
          description: `Recently accessed ${Math.round(hoursSinceAccess)} hours ago`
        });
      }
    }

    // Technology preference boost
    if (this.options.boostByTechnology && project.technologies) {
      for (const tech of project.technologies) {
        const preference = this.userPreferences.get(tech) || 0;
        if (preference > 0) {
          factors.push({
            type: ContextType.TECHNOLOGY_PREFERENCE,
            value: tech,
            impact: preference * 0.2,
            description: `User shows preference for ${tech} technology`
          });
        }
      }
    }

    // Project size consideration
    const sizeCategory = this.categorizeProjectSize(project);
    factors.push({
      type: ContextType.PROJECT_SIZE,
      value: sizeCategory,
      impact: sizeCategory === 'medium' ? 0.1 : 0, // Slight boost for medium-sized projects
      description: `Project size: ${sizeCategory}`
    });

    return factors;
  }

  /**
   * Calculate relevance score combining confidence and contextual factors
   */
  private calculateRelevanceScore(baseConfidence: number, contextualFactors: ContextualFactor[]): number {
    let totalBoost = 0;
    
    for (const factor of contextualFactors) {
      totalBoost += factor.impact;
    }

    // Apply contextual boost
    const boostedScore = baseConfidence + (totalBoost * baseConfidence);
    
    return Math.min(boostedScore, 1.0); // Cap at 1.0
  }

  /**
   * Build search indices for faster matching
   */
  private async buildIndices(): Promise<void> {
    this.projectIndex.clear();
    this.keywordIndex.clear();
    this.technologyIndex.clear();
    this.dependencyIndex.clear();

    for (const project of this.projects) {
      // Project index
      this.projectIndex.set(project.id, project);

      // Keyword index
      const keywords = this.extractKeywords(project);
      for (const keyword of keywords) {
        if (!this.keywordIndex.has(keyword)) {
          this.keywordIndex.set(keyword, new Set());
        }
        this.keywordIndex.get(keyword)!.add(project.id);
      }

      // Technology index
      if (project.technologies) {
        for (const tech of project.technologies) {
          const normalizedTech = this.normalizeString(tech);
          if (!this.technologyIndex.has(normalizedTech)) {
            this.technologyIndex.set(normalizedTech, new Set());
          }
          this.technologyIndex.get(normalizedTech)!.add(project.id);
        }
      }

      // Dependency index
      if (project.dependencies) {
        for (const dep of project.dependencies) {
          const normalizedDep = this.normalizeString(dep.name);
          if (!this.dependencyIndex.has(normalizedDep)) {
            this.dependencyIndex.set(normalizedDep, new Set());
          }
          this.dependencyIndex.get(normalizedDep)!.add(project.id);
        }
      }
    }
  }

  /**
   * Extract keywords from project data
   */
  private extractKeywords(project: Project): string[] {
    const keywords: string[] = [];
    
    // From name
    keywords.push(...this.tokenizeString(project.name));
    
    // From description
    if (project.description) {
      keywords.push(...this.tokenizeString(project.description));
    }
    
    // From path
    if (project.path) {
      keywords.push(...this.tokenizeString(project.path));
    }

    return keywords.map(k => this.normalizeString(k)).filter(k => k.length > 2);
  }

  /**
   * Tokenize string into words
   */
  private tokenizeString(text: string): string[] {
    return text.split(/[\s\-_\.\/\\]+/).filter(token => token.length > 0);
  }

  /**
   * Normalize string for comparison
   */
  private normalizeString(text: string): string {
    return text.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  }

  /**
   * Calculate Levenshtein similarity
   */
  private calculateLevenshteinSimilarity(str1: string, str2: string): number {
    const distance = this.levenshteinDistance(str1, str2);
    const maxLength = Math.max(str1.length, str2.length);
    return maxLength === 0 ? 1 : 1 - (distance / maxLength);
  }

  /**
   * Calculate Levenshtein distance
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const matrix = Array(str2.length + 1).fill(null).map(() => Array(str1.length + 1).fill(null));

    for (let i = 0; i <= str1.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= str2.length; j++) matrix[j][0] = j;

    for (let j = 1; j <= str2.length; j++) {
      for (let i = 1; i <= str1.length; i++) {
        const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1, // deletion
          matrix[j - 1][i] + 1, // insertion
          matrix[j - 1][i - 1] + indicator // substitution
        );
      }
    }

    return matrix[str2.length][str1.length];
  }

  /**
   * Calculate simple text similarity
   */
  private calculateTextSimilarity(text1: string, text2: string): number {
    const tokens1 = new Set(this.tokenizeString(this.normalizeString(text1)));
    const tokens2 = new Set(this.tokenizeString(this.normalizeString(text2)));
    
    const intersection = new Set([...tokens1].filter(x => tokens2.has(x)));
    const union = new Set([...tokens1, ...tokens2]);
    
    return union.size === 0 ? 0 : intersection.size / union.size;
  }

  /**
   * Categorize project size
   */
  private categorizeProjectSize(project: Project): string {
    const fileCount = project.fileCount || 0;
    
    if (fileCount < 50) return 'small';
    if (fileCount < 500) return 'medium';
    return 'large';
  }

  /**
   * Update recent activity
   */
  updateRecentActivity(projectId: string): void {
    this.recentActivity.set(projectId, Date.now());
  }

  /**
   * Update user preferences
   */
  updateUserPreference(technology: string, weight: number): void {
    this.userPreferences.set(technology, weight);
  }

  /**
   * Update matching options
   */
  updateOptions(newOptions: Partial<MatchingOptions>): void {
    this.options = { ...this.options, ...newOptions };
  }

  /**
   * Get matching statistics
   */
  getStatistics(): {
    totalProjects: number;
    indexedKeywords: number;
    indexedTechnologies: number;
    indexedDependencies: number;
    recentActivityEntries: number;
  } {
    return {
      totalProjects: this.projects.length,
      indexedKeywords: this.keywordIndex.size,
      indexedTechnologies: this.technologyIndex.size,
      indexedDependencies: this.dependencyIndex.size,
      recentActivityEntries: this.recentActivity.size
    };
  }
}

// Supporting interfaces
interface SearchTerms {
  projectNames: string[];
  technologies: string[];
  dependencies: string[];
  fileNames: string[];
  keywords: string[];
}