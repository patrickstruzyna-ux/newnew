import { EventEmitter } from 'events';
import { Project } from '../../types';
import { OpenAIService } from '../voice/OpenAIService';

export interface VectorIndex {
  projectId: string;
  embedding: number[];
  text: string;
  metadata: VectorMetadata;
  lastUpdated: number;
}

export interface VectorMetadata {
  projectName: string;
  description?: string;
  technologies: string[];
  dependencies: string[];
  projectType: string;
  fileCount: number;
  lastModified: number;
}

export interface SimilarityMatch {
  projectId: string;
  project: Project;
  similarity: number;
  matchedFeatures: MatchedFeature[];
  explanation: string;
}

export interface MatchedFeature {
  type: FeatureType;
  value: string;
  weight: number;
  contribution: number;
}

export interface SearchOptions {
  topK: number;
  similarityThreshold: number;
  enableFallbackSearch: boolean;
  boostFactors: BoostFactors;
  rerankResults: boolean;
  useMetadataFiltering: boolean;
}

export interface BoostFactors {
  exactMatch: number;
  technologyMatch: number;
  dependencyMatch: number;
  recencyBoost: number;
  sizeBoost: number;
}

export enum FeatureType {
  NAME_SIMILARITY = 'name_similarity',
  DESCRIPTION_SIMILARITY = 'description_similarity',
  TECHNOLOGY_MATCH = 'technology_match',
  DEPENDENCY_MATCH = 'dependency_match',
  SEMANTIC_CONTENT = 'semantic_content'
}

export class VectorSimilaritySearch extends EventEmitter {
  private vectorIndex: Map<string, VectorIndex> = new Map();
  private openAiService: OpenAIService | null = null;
  private isInitialized = false;
  private options: SearchOptions;
  private embeddingCache: Map<string, number[]> = new Map();
  private lastIndexUpdate = 0;

  constructor(
    openAiService?: OpenAIService,
    options: Partial<SearchOptions> = {}
  ) {
    super();
    
    this.openAiService = openAiService || null;
    this.options = {
      topK: 10,
      similarityThreshold: 0.6,
      enableFallbackSearch: true,
      boostFactors: {
        exactMatch: 2.0,
        technologyMatch: 1.5,
        dependencyMatch: 1.3,
        recencyBoost: 1.2,
        sizeBoost: 1.1
      },
      rerankResults: true,
      useMetadataFiltering: true,
      ...options
    };
  }

  /**
   * Initialize vector search with project data
   */
  async initialize(projects: Project[]): Promise<void> {
    try {
      await this.buildVectorIndex(projects);
      this.isInitialized = true;
      this.lastIndexUpdate = Date.now();
      
      this.emit('initialized', {
        projectCount: projects.length,
        vectorCount: this.vectorIndex.size,
        hasEmbeddings: !!this.openAiService
      });
    } catch (error) {
      this.emit('error', {
        code: 'initialization_failed',
        message: `Failed to initialize vector search: ${error.message}`,
        event: error
      });
      throw error;
    }
  }

  /**
   * Search for similar projects using semantic similarity
   */
  async searchSimilar(
    query: string,
    contextProjects?: Project[],
    filters?: SearchFilters
  ): Promise<SimilarityMatch[]> {
    if (!this.isInitialized) {
      throw new Error('Vector search not initialized');
    }

    const startTime = Date.now();
    let matches: SimilarityMatch[] = [];

    try {
      // Get query embedding
      const queryEmbedding = await this.getQueryEmbedding(query);
      
      if (queryEmbedding.length > 0) {
        // Semantic search using embeddings
        matches = await this.performSemanticSearch(queryEmbedding, query, filters);
      } else if (this.options.enableFallbackSearch) {
        // Fallback to text-based similarity
        matches = await this.performFallbackSearch(query, filters);
      }

      // Apply metadata filtering
      if (this.options.useMetadataFiltering && filters) {
        matches = this.applyMetadataFilters(matches, filters);
      }

      // Re-rank results if enabled
      if (this.options.rerankResults) {
        matches = this.rerankResults(matches, query, contextProjects);
      }

      // Apply threshold and limit results
      matches = matches
        .filter(match => match.similarity >= this.options.similarityThreshold)
        .slice(0, this.options.topK);

      const processingTime = Date.now() - startTime;
      
      this.emit('searchCompleted', {
        query,
        matches: matches.length,
        processingTime,
        useEmbeddings: queryEmbedding.length > 0
      });

      return matches;

    } catch (error) {
      this.emit('error', {
        code: 'search_failed',
        message: `Vector search failed: ${error.message}`,
        event: error
      });
      
      // Return fallback results
      if (this.options.enableFallbackSearch) {
        return this.performFallbackSearch(query, filters);
      }
      
      return [];
    }
  }

  /**
   * Build vector index from projects
   */
  private async buildVectorIndex(projects: Project[]): Promise<void> {
    this.vectorIndex.clear();
    
    const batchSize = 10; // Process in batches to avoid rate limits
    
    for (let i = 0; i < projects.length; i += batchSize) {
      const batch = projects.slice(i, i + batchSize);
      const promises = batch.map(project => this.indexProject(project));
      
      await Promise.all(promises);
      
      // Small delay between batches to respect rate limits
      if (i + batchSize < projects.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      this.emit('indexProgress', {
        processed: Math.min(i + batchSize, projects.length),
        total: projects.length
      });
    }
  }

  /**
   * Index a single project
   */
  private async indexProject(project: Project): Promise<void> {
    const text = this.createProjectText(project);
    const embedding = await this.getTextEmbedding(text);
    
    const vectorIndex: VectorIndex = {
      projectId: project.id,
      embedding,
      text,
      metadata: {
        projectName: project.name,
        description: project.description,
        technologies: project.technologies || [],
        dependencies: project.dependencies?.map(d => d.name) || [],
        projectType: project.type,
        fileCount: project.fileCount || 0,
        lastModified: project.lastModified.getTime()
      },
      lastUpdated: Date.now()
    };

    this.vectorIndex.set(project.id, vectorIndex);
  }

  /**
   * Create searchable text from project data
   */
  private createProjectText(project: Project): string {
    const parts: string[] = [];
    
    // Project name (weighted heavily)
    parts.push(project.name);
    parts.push(project.name); // Add twice for emphasis
    
    // Description
    if (project.description) {
      parts.push(project.description);
    }
    
    // Technologies
    if (project.technologies && project.technologies.length > 0) {
      parts.push(`Technologies: ${project.technologies.join(' ')}`);
      parts.push(project.technologies.join(' ')); // Add raw technologies
    }
    
    // Dependencies (top 10 most important)
    if (project.dependencies && project.dependencies.length > 0) {
      const topDeps = project.dependencies
        .slice(0, 10)
        .map(d => d.name)
        .join(' ');
      parts.push(`Dependencies: ${topDeps}`);
    }
    
    // Project type
    parts.push(`Type: ${project.type}`);
    
    // Path keywords (extracted from path)
    const pathKeywords = this.extractPathKeywords(project.path);
    if (pathKeywords.length > 0) {
      parts.push(pathKeywords.join(' '));
    }

    return parts.join(' ');
  }

  /**
   * Extract keywords from project path
   */
  private extractPathKeywords(path: string): string[] {
    return path
      .split(/[\/\\]/)
      .filter(part => part.length > 2 && !part.includes('.'))
      .slice(-3); // Take last 3 directory names
  }

  /**
   * Get query embedding
   */
  private async getQueryEmbedding(query: string): Promise<number[]> {
    if (!this.openAiService || !this.openAiService.isAvailable()) {
      return []; // Return empty array to indicate no embeddings available
    }

    // Check cache first
    const cacheKey = query.toLowerCase().trim();
    if (this.embeddingCache.has(cacheKey)) {
      return this.embeddingCache.get(cacheKey)!;
    }

    try {
      const result = await this.openAiService.generateEmbedding(query);
      this.embeddingCache.set(cacheKey, result.embedding);
      return result.embedding;
    } catch (error) {
      console.warn('Failed to get query embedding:', error);
      return [];
    }
  }

  /**
   * Get text embedding with caching
   */
  private async getTextEmbedding(text: string): Promise<number[]> {
    if (!this.openAiService || !this.openAiService.isAvailable()) {
      return []; // Return empty array for fallback mode
    }

    const cacheKey = text.substring(0, 100); // Cache key from first 100 chars
    if (this.embeddingCache.has(cacheKey)) {
      return this.embeddingCache.get(cacheKey)!;
    }

    try {
      const result = await this.openAiService.generateEmbedding(text);
      this.embeddingCache.set(cacheKey, result.embedding);
      return result.embedding;
    } catch (error) {
      console.warn('Failed to get text embedding:', error);
      return [];
    }
  }

  /**
   * Perform semantic search using embeddings
   */
  private async performSemanticSearch(
    queryEmbedding: number[],
    query: string,
    filters?: SearchFilters
  ): Promise<SimilarityMatch[]> {
    const matches: SimilarityMatch[] = [];

    for (const [projectId, vectorIndex] of this.vectorIndex) {
      if (vectorIndex.embedding.length === 0) continue; // Skip if no embedding

      const similarity = this.calculateCosineSimilarity(queryEmbedding, vectorIndex.embedding);
      
      if (similarity > 0.1) { // Very low threshold for initial filtering
        const match = await this.createSimilarityMatch(projectId, vectorIndex, similarity, query);
        if (match) {
          matches.push(match);
        }
      }
    }

    return matches.sort((a, b) => b.similarity - a.similarity);
  }

  /**
   * Perform fallback text-based search
   */
  private async performFallbackSearch(
    query: string,
    filters?: SearchFilters
  ): Promise<SimilarityMatch[]> {
    const matches: SimilarityMatch[] = [];
    const queryTerms = this.tokenizeQuery(query);

    for (const [projectId, vectorIndex] of this.vectorIndex) {
      const similarity = this.calculateTextSimilarity(queryTerms, vectorIndex.text);
      
      if (similarity > 0.1) {
        const match = await this.createSimilarityMatch(projectId, vectorIndex, similarity, query);
        if (match) {
          matches.push(match);
        }
      }
    }

    return matches.sort((a, b) => b.similarity - a.similarity);
  }

  /**
   * Create similarity match object
   */
  private async createSimilarityMatch(
    projectId: string,
    vectorIndex: VectorIndex,
    baseSimilarity: number,
    query: string
  ): Promise<SimilarityMatch | null> {
    // Note: In a real implementation, we'd need access to the Project object
    // For now, we'll create a mock project from the vector metadata
    const project: Project = {
      id: projectId,
      name: vectorIndex.metadata.projectName,
      path: '', // Would need to be stored in metadata
      type: vectorIndex.metadata.projectType as any,
      status: 'active' as any,
      description: vectorIndex.metadata.description,
      version: '',
      lastScanned: new Date(),
      lastModified: new Date(vectorIndex.metadata.lastModified),
      fileCount: vectorIndex.metadata.fileCount,
      totalSize: 0,
      technologies: vectorIndex.metadata.technologies,
      dependencies: [], // Would need full dependency objects
      metadata: {}
    };

    // Calculate matched features
    const matchedFeatures = this.identifyMatchedFeatures(query, vectorIndex);
    
    // Apply boost factors
    let boostedSimilarity = baseSimilarity;
    for (const feature of matchedFeatures) {
      boostedSimilarity += feature.contribution;
    }
    
    // Apply recency boost
    const daysSinceModified = (Date.now() - vectorIndex.metadata.lastModified) / (1000 * 60 * 60 * 24);
    if (daysSinceModified < 7) {
      boostedSimilarity *= this.options.boostFactors.recencyBoost;
    }

    // Normalize to [0, 1]
    boostedSimilarity = Math.min(boostedSimilarity, 1.0);

    const explanation = this.generateMatchExplanation(matchedFeatures, baseSimilarity);

    return {
      projectId,
      project,
      similarity: boostedSimilarity,
      matchedFeatures,
      explanation
    };
  }

  /**
   * Identify matched features between query and project
   */
  private identifyMatchedFeatures(query: string, vectorIndex: VectorIndex): MatchedFeature[] {
    const features: MatchedFeature[] = [];
    const queryLower = query.toLowerCase();
    
    // Name similarity
    if (vectorIndex.metadata.projectName.toLowerCase().includes(queryLower)) {
      features.push({
        type: FeatureType.NAME_SIMILARITY,
        value: vectorIndex.metadata.projectName,
        weight: 0.4,
        contribution: 0.3 * this.options.boostFactors.exactMatch
      });
    }

    // Description similarity
    if (vectorIndex.metadata.description && 
        vectorIndex.metadata.description.toLowerCase().includes(queryLower)) {
      features.push({
        type: FeatureType.DESCRIPTION_SIMILARITY,
        value: vectorIndex.metadata.description,
        weight: 0.2,
        contribution: 0.1
      });
    }

    // Technology matches
    for (const tech of vectorIndex.metadata.technologies) {
      if (queryLower.includes(tech.toLowerCase()) || tech.toLowerCase().includes(queryLower)) {
        features.push({
          type: FeatureType.TECHNOLOGY_MATCH,
          value: tech,
          weight: 0.3,
          contribution: 0.2 * this.options.boostFactors.technologyMatch
        });
      }
    }

    // Dependency matches
    for (const dep of vectorIndex.metadata.dependencies) {
      if (queryLower.includes(dep.toLowerCase())) {
        features.push({
          type: FeatureType.DEPENDENCY_MATCH,
          value: dep,
          weight: 0.1,
          contribution: 0.1 * this.options.boostFactors.dependencyMatch
        });
      }
    }

    return features;
  }

  /**
   * Calculate cosine similarity between vectors
   */
  private calculateCosineSimilarity(vec1: number[], vec2: number[]): number {
    if (vec1.length !== vec2.length) {
      throw new Error('Vector dimensions must match');
    }

    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    for (let i = 0; i < vec1.length; i++) {
      dotProduct += vec1[i] * vec2[i];
      norm1 += vec1[i] * vec1[i];
      norm2 += vec2[i] * vec2[i];
    }

    const magnitude = Math.sqrt(norm1) * Math.sqrt(norm2);
    return magnitude === 0 ? 0 : dotProduct / magnitude;
  }

  /**
   * Calculate text similarity for fallback search
   */
  private calculateTextSimilarity(queryTerms: string[], text: string): number {
    const textTerms = this.tokenizeText(text);
    const textTermsSet = new Set(textTerms);
    
    let matches = 0;
    for (const term of queryTerms) {
      if (textTermsSet.has(term)) {
        matches++;
      }
    }

    return queryTerms.length > 0 ? matches / queryTerms.length : 0;
  }

  /**
   * Tokenize query into terms
   */
  private tokenizeQuery(query: string): string[] {
    return query
      .toLowerCase()
      .split(/\s+/)
      .filter(term => term.length > 2)
      .map(term => term.replace(/[^\w]/g, ''));
  }

  /**
   * Tokenize text into terms
   */
  private tokenizeText(text: string): string[] {
    return text
      .toLowerCase()
      .split(/\s+/)
      .filter(term => term.length > 2)
      .map(term => term.replace(/[^\w]/g, ''));
  }

  /**
   * Apply metadata filters to results
   */
  private applyMetadataFilters(matches: SimilarityMatch[], filters: SearchFilters): SimilarityMatch[] {
    return matches.filter(match => {
      const metadata = this.vectorIndex.get(match.projectId)?.metadata;
      if (!metadata) return false;

      // Technology filter
      if (filters.technologies && filters.technologies.length > 0) {
        const hasMatchingTech = filters.technologies.some(tech => 
          metadata.technologies.includes(tech)
        );
        if (!hasMatchingTech) return false;
      }

      // Project type filter
      if (filters.projectTypes && filters.projectTypes.length > 0) {
        if (!filters.projectTypes.includes(metadata.projectType)) return false;
      }

      // Date range filter
      if (filters.modifiedAfter) {
        if (metadata.lastModified < filters.modifiedAfter.getTime()) return false;
      }

      // Size filter
      if (filters.minFileCount !== undefined) {
        if (metadata.fileCount < filters.minFileCount) return false;
      }

      return true;
    });
  }

  /**
   * Re-rank results based on additional context
   */
  private rerankResults(
    matches: SimilarityMatch[],
    query: string,
    contextProjects?: Project[]
  ): SimilarityMatch[] {
    if (!contextProjects || contextProjects.length === 0) {
      return matches;
    }

    // Boost projects that are similar to context projects
    const contextTechnologies = new Set<string>();
    const contextTypes = new Set<string>();
    
    for (const project of contextProjects) {
      if (project.technologies) {
        project.technologies.forEach(tech => contextTechnologies.add(tech));
      }
      contextTypes.add(project.type);
    }

    return matches.map(match => {
      const metadata = this.vectorIndex.get(match.projectId)?.metadata;
      if (!metadata) return match;

      let rerankBoost = 0;

      // Boost for matching technologies
      const matchingTechs = metadata.technologies.filter(tech => contextTechnologies.has(tech));
      rerankBoost += matchingTechs.length * 0.1;

      // Boost for matching project type
      if (contextTypes.has(metadata.projectType)) {
        rerankBoost += 0.15;
      }

      return {
        ...match,
        similarity: Math.min(match.similarity + rerankBoost, 1.0)
      };
    }).sort((a, b) => b.similarity - a.similarity);
  }

  /**
   * Generate explanation for match
   */
  private generateMatchExplanation(features: MatchedFeature[], baseSimilarity: number): string {
    if (features.length === 0) {
      return `Semantic similarity: ${Math.round(baseSimilarity * 100)}%`;
    }

    const explanations: string[] = [];
    
    for (const feature of features) {
      switch (feature.type) {
        case FeatureType.NAME_SIMILARITY:
          explanations.push(`name contains "${feature.value}"`);
          break;
        case FeatureType.TECHNOLOGY_MATCH:
          explanations.push(`uses ${feature.value}`);
          break;
        case FeatureType.DEPENDENCY_MATCH:
          explanations.push(`depends on ${feature.value}`);
          break;
        case FeatureType.DESCRIPTION_SIMILARITY:
          explanations.push(`description match`);
          break;
      }
    }

    return `Match: ${explanations.join(', ')} (${Math.round(baseSimilarity * 100)}% semantic similarity)`;
  }

  /**
   * Update index for a single project
   */
  async updateProject(project: Project): Promise<void> {
    await this.indexProject(project);
    this.emit('projectUpdated', { projectId: project.id });
  }

  /**
   * Remove project from index
   */
  removeProject(projectId: string): void {
    this.vectorIndex.delete(projectId);
    this.emit('projectRemoved', { projectId });
  }

  /**
   * Clear embedding cache
   */
  clearCache(): void {
    this.embeddingCache.clear();
    this.emit('cacheCleared');
  }

  /**
   * Get search statistics
   */
  getStatistics(): {
    indexSize: number;
    embeddingCacheSize: number;
    lastIndexUpdate: number;
    hasEmbeddingService: boolean;
  } {
    return {
      indexSize: this.vectorIndex.size,
      embeddingCacheSize: this.embeddingCache.size,
      lastIndexUpdate: this.lastIndexUpdate,
      hasEmbeddingService: !!this.openAiService
    };
  }

  /**
   * Update search options
   */
  updateOptions(newOptions: Partial<SearchOptions>): void {
    this.options = { ...this.options, ...newOptions };
  }
}

// Supporting interfaces
export interface SearchFilters {
  technologies?: string[];
  projectTypes?: string[];
  modifiedAfter?: Date;
  minFileCount?: number;
  maxFileCount?: number;
}