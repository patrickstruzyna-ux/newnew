import { EventEmitter } from 'events';
import { NLPResult, Entity } from '../voice/NaturalLanguageProcessor';
import { ProjectMatch, MatchReason, ContextualFactor } from './ProjectMatcher';

export interface ConfidenceScore {
  overall: number;
  components: ConfidenceComponent[];
  breakdown: ConfidenceBreakdown;
  recommendation: Recommendation;
  uncertaintyFactors: UncertaintyFactor[];
}

export interface ConfidenceComponent {
  name: string;
  score: number;
  weight: number;
  contribution: number;
  explanation: string;
  reliability: number;
}

export interface ConfidenceBreakdown {
  speechQuality: number;
  intentCertainty: number;
  entityPrecision: number;
  contextualRelevance: number;
  historicalConsistency: number;
  ambiguityLevel: number;
}

export interface Recommendation {
  action: RecommendedAction;
  confidence: number;
  reasoning: string;
  alternatives: Alternative[];
  clarificationNeeded: boolean;
  suggestedQuestions: string[];
}

export interface Alternative {
  action: RecommendedAction;
  confidence: number;
  reasoning: string;
}

export interface UncertaintyFactor {
  type: UncertaintyType;
  impact: number;
  description: string;
  mitigation: string;
}

export enum RecommendedAction {
  EXECUTE_COMMAND = 'execute_command',
  REQUEST_CLARIFICATION = 'request_clarification',
  SUGGEST_ALTERNATIVES = 'suggest_alternatives',
  SHOW_OPTIONS = 'show_options',
  RETRY_RECOGNITION = 'retry_recognition',
  ESCALATE_TO_MANUAL = 'escalate_to_manual'
}

export enum UncertaintyType {
  SPEECH_UNCLEAR = 'speech_unclear',
  MULTIPLE_INTENTS = 'multiple_intents',
  AMBIGUOUS_ENTITIES = 'ambiguous_entities',
  MISSING_CONTEXT = 'missing_context',
  CONFLICTING_INFORMATION = 'conflicting_information',
  INSUFFICIENT_DATA = 'insufficient_data'
}

export interface ScoringOptions {
  speechQualityWeight: number;
  intentWeight: number;
  entityWeight: number;
  contextWeight: number;
  historyWeight: number;
  minimumExecutionThreshold: number;
  clarificationThreshold: number;
  ambiguityTolerance: number;
  enableAdaptiveLearning: boolean;
}

export class ConfidenceScorer extends EventEmitter {
  private options: ScoringOptions;
  private historicalAccuracy: Map<string, number[]> = new Map();
  private userFeedback: Map<string, number> = new Map();
  private contextPatterns: Map<string, number> = new Map();
  private executionHistory: ExecutionRecord[] = [];

  constructor(options: Partial<ScoringOptions> = {}) {
    super();
    
    this.options = {
      speechQualityWeight: 0.25,
      intentWeight: 0.30,
      entityWeight: 0.20,
      contextWeight: 0.15,
      historyWeight: 0.10,
      minimumExecutionThreshold: 0.75,
      clarificationThreshold: 0.50,
      ambiguityTolerance: 0.30,
      enableAdaptiveLearning: true,
      ...options
    };
  }

  /**
   * Calculate comprehensive confidence score
   */
  async calculateConfidence(
    nlpResult: NLPResult,
    projectMatches: ProjectMatch[],
    audioQuality?: any,
    userContext?: any
  ): Promise<ConfidenceScore> {
    const components: ConfidenceComponent[] = [];

    // Speech quality component
    const speechComponent = this.calculateSpeechQualityScore(nlpResult, audioQuality);
    components.push(speechComponent);

    // Intent certainty component
    const intentComponent = this.calculateIntentCertaintyScore(nlpResult);
    components.push(intentComponent);

    // Entity precision component
    const entityComponent = this.calculateEntityPrecisionScore(nlpResult);
    components.push(entityComponent);

    // Contextual relevance component
    const contextComponent = this.calculateContextualRelevanceScore(projectMatches, userContext);
    components.push(contextComponent);

    // Historical consistency component
    const historyComponent = this.calculateHistoricalConsistencyScore(nlpResult);
    components.push(historyComponent);

    // Calculate overall confidence
    const overall = this.calculateOverallConfidence(components);

    // Create breakdown
    const breakdown = this.createConfidenceBreakdown(components, nlpResult, projectMatches);

    // Identify uncertainty factors
    const uncertaintyFactors = this.identifyUncertaintyFactors(nlpResult, projectMatches, components);

    // Generate recommendation
    const recommendation = this.generateRecommendation(overall, breakdown, uncertaintyFactors, nlpResult, projectMatches);

    const confidenceScore: ConfidenceScore = {
      overall,
      components,
      breakdown,
      recommendation,
      uncertaintyFactors
    };

    this.emit('confidenceCalculated', confidenceScore);
    return confidenceScore;
  }

  /**
   * Calculate speech quality score
   */
  private calculateSpeechQualityScore(nlpResult: NLPResult, audioQuality?: any): ConfidenceComponent {
    let score = 0.8; // Default score

    if (audioQuality) {
      // Use actual audio quality metrics
      const signalToNoise = audioQuality.signalToNoiseRatio || 15;
      const clarity = audioQuality.clarity || 0.8;
      const stability = audioQuality.stability || 0.8;

      // Normalize signal-to-noise ratio (typical range: 5-30 dB)
      const snrScore = Math.min(Math.max((signalToNoise - 5) / 25, 0), 1);
      
      score = (snrScore * 0.4 + clarity * 0.4 + stability * 0.2);
    } else {
      // Estimate from NLP confidence
      score = Math.min(nlpResult.confidence * 1.2, 1.0);
    }

    const reliability = audioQuality ? 0.9 : 0.6; // Lower reliability without actual audio metrics

    return {
      name: 'Speech Quality',
      score,
      weight: this.options.speechQualityWeight,
      contribution: score * this.options.speechQualityWeight,
      explanation: `Audio quality and speech recognition accuracy`,
      reliability
    };
  }

  /**
   * Calculate intent certainty score
   */
  private calculateIntentCertaintyScore(nlpResult: NLPResult): ConfidenceComponent {
    let score = 0.5; // Default for unknown intent

    if (nlpResult.intent) {
      score = nlpResult.intent.confidence;

      // Boost for high-confidence single intent
      if (nlpResult.alternatives.length === 0) {
        score = Math.min(score * 1.1, 1.0);
      }

      // Penalize for multiple competing intents
      if (nlpResult.alternatives.length > 1) {
        const topAlternativeConfidence = nlpResult.alternatives[0].confidence;
        const confidenceGap = score - topAlternativeConfidence;
        
        if (confidenceGap < 0.2) {
          score *= 0.8; // Reduce confidence for close alternatives
        }
      }

      // Boost for intents with good historical performance
      const historicalAccuracy = this.getHistoricalAccuracy(nlpResult.intent.name);
      if (historicalAccuracy > 0.8) {
        score = Math.min(score * 1.05, 1.0);
      }
    }

    return {
      name: 'Intent Certainty',
      score,
      weight: this.options.intentWeight,
      contribution: score * this.options.intentWeight,
      explanation: `Confidence in understanding user's intended action`,
      reliability: 0.85
    };
  }

  /**
   * Calculate entity precision score
   */
  private calculateEntityPrecisionScore(nlpResult: NLPResult): ConfidenceComponent {
    if (nlpResult.entities.length === 0) {
      return {
        name: 'Entity Precision',
        score: 0.7, // Neutral score for commands without entities
        weight: this.options.entityWeight,
        contribution: 0.7 * this.options.entityWeight,
        explanation: 'No entities required for this command',
        reliability: 0.8
      };
    }

    // Calculate average entity confidence
    const avgEntityConfidence = nlpResult.entities.reduce((sum, entity) => sum + entity.confidence, 0) / nlpResult.entities.length;

    // Check for required entities if intent is known
    let requiredEntitiesScore = 1.0;
    if (nlpResult.intent && nlpResult.intent.requiredEntities.length > 0) {
      const foundRequiredEntities = nlpResult.intent.requiredEntities.filter(required =>
        nlpResult.entities.some(entity => entity.type === required)
      ).length;
      
      requiredEntitiesScore = foundRequiredEntities / nlpResult.intent.requiredEntities.length;
    }

    // Check for entity conflicts or ambiguities
    let ambiguityPenalty = 0;
    const entityTypes = new Map<string, number>();
    
    for (const entity of nlpResult.entities) {
      entityTypes.set(entity.type, (entityTypes.get(entity.type) || 0) + 1);
    }

    for (const [type, count] of entityTypes) {
      if (count > 1) {
        ambiguityPenalty += 0.1; // Penalty for multiple entities of same type
      }
    }

    const score = Math.max((avgEntityConfidence * 0.6 + requiredEntitiesScore * 0.4) - ambiguityPenalty, 0);

    return {
      name: 'Entity Precision',
      score,
      weight: this.options.entityWeight,
      contribution: score * this.options.entityWeight,
      explanation: `Accuracy and completeness of extracted information`,
      reliability: 0.8
    };
  }

  /**
   * Calculate contextual relevance score
   */
  private calculateContextualRelevanceScore(projectMatches: ProjectMatch[], userContext?: any): ConfidenceComponent {
    if (projectMatches.length === 0) {
      return {
        name: 'Contextual Relevance',
        score: 0.3,
        weight: this.options.contextWeight,
        contribution: 0.3 * this.options.contextWeight,
        explanation: 'No relevant projects found',
        reliability: 0.7
      };
    }

    // Use best match confidence as base score
    const bestMatch = projectMatches[0];
    let score = bestMatch.confidence;

    // Boost for clear winner (significant gap to second-best)
    if (projectMatches.length > 1) {
      const confidenceGap = bestMatch.confidence - projectMatches[1].confidence;
      if (confidenceGap > 0.3) {
        score = Math.min(score * 1.1, 1.0);
      } else if (confidenceGap < 0.1) {
        score *= 0.9; // Penalize for ambiguous matches
      }
    }

    // Consider contextual factors
    const contextualBoost = bestMatch.contextualFactors.reduce((sum, factor) => sum + factor.impact, 0);
    score = Math.min(score + contextualBoost, 1.0);

    return {
      name: 'Contextual Relevance',
      score,
      weight: this.options.contextWeight,
      contribution: score * this.options.contextWeight,
      explanation: `Relevance to current project context and user patterns`,
      reliability: 0.75
    };
  }

  /**
   * Calculate historical consistency score
   */
  private calculateHistoricalConsistencyScore(nlpResult: NLPResult): ConfidenceComponent {
    let score = 0.7; // Default score

    if (nlpResult.intent) {
      const intentName = nlpResult.intent.name;
      const historicalAccuracy = this.getHistoricalAccuracy(intentName);
      
      // Weight historical performance
      score = historicalAccuracy * 0.6 + score * 0.4;

      // Check for pattern consistency
      const patternKey = this.createPatternKey(nlpResult);
      const patternScore = this.contextPatterns.get(patternKey) || 0.5;
      score = score * 0.7 + patternScore * 0.3;
    }

    return {
      name: 'Historical Consistency',
      score,
      weight: this.options.historyWeight,
      contribution: score * this.options.historyWeight,
      explanation: `Consistency with past successful interactions`,
      reliability: 0.6
    };
  }

  /**
   * Calculate overall confidence from components
   */
  private calculateOverallConfidence(components: ConfidenceComponent[]): number {
    const weightedSum = components.reduce((sum, component) => sum + component.contribution, 0);
    const totalWeight = components.reduce((sum, component) => sum + component.weight, 0);
    
    return totalWeight > 0 ? weightedSum / totalWeight : 0;
  }

  /**
   * Create confidence breakdown
   */
  private createConfidenceBreakdown(
    components: ConfidenceComponent[],
    nlpResult: NLPResult,
    projectMatches: ProjectMatch[]
  ): ConfidenceBreakdown {
    const speechQuality = components.find(c => c.name === 'Speech Quality')?.score || 0;
    const intentCertainty = components.find(c => c.name === 'Intent Certainty')?.score || 0;
    const entityPrecision = components.find(c => c.name === 'Entity Precision')?.score || 0;
    const contextualRelevance = components.find(c => c.name === 'Contextual Relevance')?.score || 0;
    const historicalConsistency = components.find(c => c.name === 'Historical Consistency')?.score || 0;

    // Calculate ambiguity level
    let ambiguityLevel = 0;
    if (nlpResult.alternatives.length > 0) {
      ambiguityLevel += 0.3;
    }
    if (projectMatches.length > 1 && projectMatches[1].confidence > 0.6) {
      ambiguityLevel += 0.3;
    }
    if (nlpResult.entities.some(e => e.confidence < 0.7)) {
      ambiguityLevel += 0.2;
    }

    return {
      speechQuality,
      intentCertainty,
      entityPrecision,
      contextualRelevance,
      historicalConsistency,
      ambiguityLevel: Math.min(ambiguityLevel, 1.0)
    };
  }

  /**
   * Identify uncertainty factors
   */
  private identifyUncertaintyFactors(
    nlpResult: NLPResult,
    projectMatches: ProjectMatch[],
    components: ConfidenceComponent[]
  ): UncertaintyFactor[] {
    const factors: UncertaintyFactor[] = [];

    // Speech quality issues
    const speechComponent = components.find(c => c.name === 'Speech Quality');
    if (speechComponent && speechComponent.score < 0.6) {
      factors.push({
        type: UncertaintyType.SPEECH_UNCLEAR,
        impact: 0.8 - speechComponent.score,
        description: 'Audio quality may affect recognition accuracy',
        mitigation: 'Consider asking user to repeat the command'
      });
    }

    // Multiple competing intents
    if (nlpResult.alternatives.length > 0 && nlpResult.alternatives[0].confidence > 0.6) {
      factors.push({
        type: UncertaintyType.MULTIPLE_INTENTS,
        impact: nlpResult.alternatives[0].confidence,
        description: `Alternative interpretation: ${nlpResult.alternatives[0].intent.name}`,
        mitigation: 'Ask for clarification between the possible intents'
      });
    }

    // Ambiguous entities
    const lowConfidenceEntities = nlpResult.entities.filter(e => e.confidence < 0.6);
    if (lowConfidenceEntities.length > 0) {
      factors.push({
        type: UncertaintyType.AMBIGUOUS_ENTITIES,
        impact: 0.3,
        description: `Uncertain about: ${lowConfidenceEntities.map(e => e.value).join(', ')}`,
        mitigation: 'Request clarification for specific entities'
      });
    }

    // Missing required entities
    if (nlpResult.intent && nlpResult.intent.requiredEntities.length > 0) {
      const missingEntities = nlpResult.intent.requiredEntities.filter(required =>
        !nlpResult.entities.some(entity => entity.type === required)
      );
      
      if (missingEntities.length > 0) {
        factors.push({
          type: UncertaintyType.MISSING_CONTEXT,
          impact: 0.5,
          description: `Missing required information: ${missingEntities.join(', ')}`,
          mitigation: 'Ask user to provide missing information'
        });
      }
    }

    // Multiple similar project matches
    if (projectMatches.length > 1) {
      const topTwo = projectMatches.slice(0, 2);
      if (Math.abs(topTwo[0].confidence - topTwo[1].confidence) < 0.2) {
        factors.push({
          type: UncertaintyType.CONFLICTING_INFORMATION,
          impact: 0.4,
          description: `Multiple projects match: ${topTwo.map(m => m.project.name).join(', ')}`,
          mitigation: 'Show options for user to select'
        });
      }
    }

    return factors;
  }

  /**
   * Generate recommendation based on confidence analysis
   */
  private generateRecommendation(
    overallConfidence: number,
    breakdown: ConfidenceBreakdown,
    uncertaintyFactors: UncertaintyFactor[],
    nlpResult: NLPResult,
    projectMatches: ProjectMatch[]
  ): Recommendation {
    const alternatives: Alternative[] = [];
    let clarificationNeeded = false;
    const suggestedQuestions: string[] = [];

    // Determine primary action
    let action: RecommendedAction;
    let reasoning: string;

    if (overallConfidence >= this.options.minimumExecutionThreshold) {
      action = RecommendedAction.EXECUTE_COMMAND;
      reasoning = `High confidence (${Math.round(overallConfidence * 100)}%) - safe to execute`;
    } else if (overallConfidence >= this.options.clarificationThreshold) {
      action = RecommendedAction.REQUEST_CLARIFICATION;
      reasoning = `Moderate confidence (${Math.round(overallConfidence * 100)}%) - clarification recommended`;
      clarificationNeeded = true;
      
      // Generate specific clarification questions
      for (const factor of uncertaintyFactors) {
        if (factor.type === UncertaintyType.MULTIPLE_INTENTS) {
          suggestedQuestions.push(`Did you want to ${nlpResult.intent?.name.replace('_', ' ')} or ${nlpResult.alternatives[0].intent.name.replace('_', ' ')}?`);
        } else if (factor.type === UncertaintyType.AMBIGUOUS_ENTITIES) {
          suggestedQuestions.push(`Which specific ${factor.description.toLowerCase()} did you mean?`);
        } else if (factor.type === UncertaintyType.MISSING_CONTEXT) {
          suggestedQuestions.push(`Could you specify ${factor.description.toLowerCase()}?`);
        }
      }
    } else if (breakdown.ambiguityLevel > this.options.ambiguityTolerance) {
      action = RecommendedAction.SHOW_OPTIONS;
      reasoning = `High ambiguity - showing options for user selection`;
    } else if (breakdown.speechQuality < 0.4) {
      action = RecommendedAction.RETRY_RECOGNITION;
      reasoning = `Poor audio quality - recommend retrying voice input`;
    } else {
      action = RecommendedAction.ESCALATE_TO_MANUAL;
      reasoning = `Low confidence (${Math.round(overallConfidence * 100)}%) - manual intervention suggested`;
    }

    // Generate alternatives
    if (nlpResult.alternatives.length > 0) {
      alternatives.push({
        action: RecommendedAction.EXECUTE_COMMAND,
        confidence: nlpResult.alternatives[0].confidence,
        reasoning: `Alternative interpretation: ${nlpResult.alternatives[0].intent.name}`
      });
    }

    if (projectMatches.length > 1) {
      alternatives.push({
        action: RecommendedAction.SHOW_OPTIONS,
        confidence: 0.8,
        reasoning: `Show all ${projectMatches.length} matching projects`
      });
    }

    return {
      action,
      confidence: overallConfidence,
      reasoning,
      alternatives,
      clarificationNeeded,
      suggestedQuestions
    };
  }

  /**
   * Record execution result for learning
   */
  recordExecution(
    nlpResult: NLPResult,
    projectMatches: ProjectMatch[],
    confidenceScore: ConfidenceScore,
    success: boolean,
    userFeedback?: number
  ): void {
    const record: ExecutionRecord = {
      timestamp: Date.now(),
      nlpResult,
      projectMatches,
      confidenceScore,
      success,
      userFeedback
    };

    this.executionHistory.push(record);

    // Update historical accuracy
    if (nlpResult.intent) {
      const intentName = nlpResult.intent.name;
      const accuracyHistory = this.historicalAccuracy.get(intentName) || [];
      accuracyHistory.push(success ? 1 : 0);
      
      // Keep only last 50 records
      if (accuracyHistory.length > 50) {
        accuracyHistory.splice(0, accuracyHistory.length - 50);
      }
      
      this.historicalAccuracy.set(intentName, accuracyHistory);
    }

    // Update pattern recognition
    if (this.options.enableAdaptiveLearning) {
      this.updatePatternLearning(nlpResult, success);
    }

    // Store user feedback
    if (userFeedback !== undefined) {
      const key = this.createPatternKey(nlpResult);
      this.userFeedback.set(key, userFeedback);
    }

    this.emit('executionRecorded', record);
  }

  /**
   * Get historical accuracy for intent
   */
  private getHistoricalAccuracy(intentName: string): number {
    const history = this.historicalAccuracy.get(intentName);
    if (!history || history.length === 0) {
      return 0.7; // Default neutral accuracy
    }

    return history.reduce((sum, val) => sum + val, 0) / history.length;
  }

  /**
   * Create pattern key for learning
   */
  private createPatternKey(nlpResult: NLPResult): string {
    const intentName = nlpResult.intent?.name || 'unknown';
    const entityTypes = nlpResult.entities.map(e => e.type).sort().join(',');
    return `${intentName}:${entityTypes}`;
  }

  /**
   * Update pattern learning
   */
  private updatePatternLearning(nlpResult: NLPResult, success: boolean): void {
    const patternKey = this.createPatternKey(nlpResult);
    const currentScore = this.contextPatterns.get(patternKey) || 0.5;
    
    // Adaptive learning with decay
    const learningRate = 0.1;
    const newScore = currentScore + learningRate * (success ? 1 : 0 - currentScore);
    
    this.contextPatterns.set(patternKey, newScore);
  }

  /**
   * Update scoring options
   */
  updateOptions(newOptions: Partial<ScoringOptions>): void {
    this.options = { ...this.options, ...newOptions };
  }

  /**
   * Get performance statistics
   */
  getPerformanceStats(): {
    totalExecutions: number;
    successRate: number;
    averageConfidence: number;
    topIntents: Array<{ intent: string; accuracy: number; count: number }>;
  } {
    const totalExecutions = this.executionHistory.length;
    const successCount = this.executionHistory.filter(r => r.success).length;
    const successRate = totalExecutions > 0 ? successCount / totalExecutions : 0;
    
    const avgConfidence = totalExecutions > 0 
      ? this.executionHistory.reduce((sum, r) => sum + r.confidenceScore.overall, 0) / totalExecutions
      : 0;

    const intentStats = new Map<string, { correct: number; total: number }>();
    
    for (const record of this.executionHistory) {
      if (record.nlpResult.intent) {
        const intent = record.nlpResult.intent.name;
        const stats = intentStats.get(intent) || { correct: 0, total: 0 };
        stats.total++;
        if (record.success) stats.correct++;
        intentStats.set(intent, stats);
      }
    }

    const topIntents = Array.from(intentStats.entries())
      .map(([intent, stats]) => ({
        intent,
        accuracy: stats.correct / stats.total,
        count: stats.total
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalExecutions,
      successRate,
      averageConfidence: avgConfidence,
      topIntents
    };
  }
}

// Supporting interfaces
interface ExecutionRecord {
  timestamp: number;
  nlpResult: NLPResult;
  projectMatches: ProjectMatch[];
  confidenceScore: ConfidenceScore;
  success: boolean;
  userFeedback?: number;
}