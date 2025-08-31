import { EventEmitter } from 'events';
import { Project, CommandIntent, Entity } from '../../types';
import { DatabaseManager } from '../database/DatabaseManager';

export interface ContextAnalysisResult {
  matchedProjects: Project[];
  confidence: number;
  entities: Entity[];
  reasoning: string;
}

export class ContextAnalyzer extends EventEmitter {
  private databaseManager: DatabaseManager;

  constructor(databaseManager: DatabaseManager) {
    super();
    this.databaseManager = databaseManager;
  }

  /**
   * Analyze a voice command for context and matching projects
   */
  async analyzeCommand(transcript: string, intent: CommandIntent): Promise<ContextAnalysisResult> {
    try {
      const entities = this.extractEntities(transcript);
      const matchedProjects = await this.findMatchingProjects(transcript, entities);
      const confidence = this.calculateConfidence(transcript, entities, matchedProjects);

      return {
        matchedProjects,
        confidence,
        entities,
        reasoning: `Found ${matchedProjects.length} projects matching the command`
      };
    } catch (error) {
      console.error('Error analyzing command context:', error);
      return {
        matchedProjects: [],
        confidence: 0,
        entities: [],
        reasoning: 'Error during analysis'
      };
    }
  }

  /**
   * Extract entities from transcript (stub implementation)
   */
  private extractEntities(transcript: string): Entity[] {
    const entities: Entity[] = [];
    const text = transcript.toLowerCase();

    // Simple keyword extraction
    const projectKeywords = ['project', 'app', 'application', 'service', 'api'];
    const techKeywords = ['react', 'vue', 'angular', 'node', 'python', 'java', 'typescript'];

    for (const keyword of projectKeywords) {
      const index = text.indexOf(keyword);
      if (index !== -1) {
        entities.push({
          type: 'project_name',
          value: keyword,
          confidence: 0.7,
          startIndex: index,
          endIndex: index + keyword.length
        });
      }
    }

    for (const keyword of techKeywords) {
      const index = text.indexOf(keyword);
      if (index !== -1) {
        entities.push({
          type: 'technology',
          value: keyword,
          confidence: 0.8,
          startIndex: index,
          endIndex: index + keyword.length
        });
      }
    }

    return entities;
  }

  /**
   * Find projects matching the command (stub implementation)
   */
  private async findMatchingProjects(transcript: string, entities: Entity[]): Promise<Project[]> {
    try {
      // Simple text search for now
      const searchResult = await this.databaseManager.searchProjects({
        text: transcript,
        filters: [],
        limit: 5
      });

      return searchResult.items;
    } catch (error) {
      console.error('Error finding matching projects:', error);
      return [];
    }
  }

  /**
   * Calculate confidence score for the match
   */
  private calculateConfidence(transcript: string, entities: Entity[], projects: Project[]): number {
    let confidence = 0;

    // Base confidence for having entities
    if (entities.length > 0) {
      confidence += 0.3;
    }

    // Confidence boost for finding projects
    if (projects.length > 0) {
      confidence += 0.4;
    }

    // Confidence based on transcript quality
    if (transcript.length > 10 && transcript.split(' ').length > 2) {
      confidence += 0.2;
    }

    // Confidence based on entity confidence
    const avgEntityConfidence = entities.reduce((sum, e) => sum + e.confidence, 0) / entities.length;
    if (avgEntityConfidence > 0) {
      confidence += avgEntityConfidence * 0.1;
    }

    return Math.min(confidence, 1.0);
  }

  /**
   * Get project recommendations based on usage patterns
   */
  async getProjectRecommendations(): Promise<Project[]> {
    try {
      // Return recently modified projects as recommendations
      const result = await this.databaseManager.searchProjects({
        text: '',
        filters: [],
        sortBy: { field: 'last_modified', label: 'Last Modified' },
        sortOrder: 'desc',
        limit: 10
      });

      return result.items;
    } catch (error) {
      console.error('Error getting project recommendations:', error);
      return [];
    }
  }
}