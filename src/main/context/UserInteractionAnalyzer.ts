import { EventEmitter } from 'events';
import { VoiceInteraction, Project } from '../../types';
import { NLPResult, Intent, Entity } from '../voice/NaturalLanguageProcessor';
import { ProjectMatch } from './ProjectMatcher';

export interface UserProfile {
  userId: string;
  preferences: UserPreferences;
  workPatterns: WorkPattern[];
  behaviorMetrics: BehaviorMetrics;
  personalizedWeights: PersonalizedWeights;
  lastUpdated: number;
}

export interface UserPreferences {
  preferredProjects: ProjectPreference[];
  preferredTechnologies: TechnologyPreference[];
  commandFrequency: Map<string, number>;
  timePreferences: TimePreference[];
  verbosityLevel: 'minimal' | 'standard' | 'detailed';
  confirmationLevel: 'always' | 'risky_only' | 'never';
}

export interface ProjectPreference {
  projectId: string;
  accessFrequency: number;
  lastAccessed: number;
  userRating: number; // 1-5 scale
  contextTags: string[];
}

export interface TechnologyPreference {
  technology: string;
  proficiencyLevel: number; // 1-5 scale
  interestLevel: number; // 1-5 scale
  lastUsed: number;
  associatedProjects: string[];
}

export interface WorkPattern {
  patternType: PatternType;
  timeRange: TimeRange;
  frequency: number;
  confidence: number;
  associatedActions: string[];
  contextFactors: string[];
}

export interface BehaviorMetrics {
  totalInteractions: number;
  successRate: number;
  averageSessionLength: number;
  commandComplexity: number;
  errorRecoveryRate: number;
  learningVelocity: number;
  adaptationSpeed: number;
}

export interface PersonalizedWeights {
  speechQualityTolerance: number;
  ambiguityTolerance: number;
  contextualRelevanceWeight: number;
  recencyBias: number;
  technologyBias: Map<string, number>;
  commandSpecificWeights: Map<string, number>;
}

export interface TimeRange {
  startHour: number;
  endHour: number;
  dayOfWeek?: number[]; // 0-6, Sunday-Saturday
  frequency: 'daily' | 'weekly' | 'irregular';
}

export interface TimePreference {
  action: string;
  preferredTime: TimeRange;
  efficiency: number;
}

export interface PersonalizationRecommendation {
  type: RecommendationType;
  suggestion: string;
  confidence: number;
  reasoning: string;
  impact: number;
  implementation: string;
}

export enum PatternType {
  PROJECT_SWITCHING = 'project_switching',
  DAILY_ROUTINE = 'daily_routine',
  TECHNOLOGY_FOCUS = 'technology_focus',
  COMMAND_SEQUENCE = 'command_sequence',
  ERROR_PATTERN = 'error_pattern',
  LEARNING_CURVE = 'learning_curve'
}

export enum RecommendationType {
  SHORTCUT_SUGGESTION = 'shortcut_suggestion',
  WORKFLOW_OPTIMIZATION = 'workflow_optimization',
  COMMAND_IMPROVEMENT = 'command_improvement',
  PREFERENCE_ADJUSTMENT = 'preference_adjustment',
  TRAINING_RECOMMENDATION = 'training_recommendation'
}

export class UserInteractionAnalyzer extends EventEmitter {
  private userProfile: UserProfile;
  private interactionHistory: VoiceInteraction[] = [];
  private sessionData: Map<string, SessionData> = new Map();
  private patternCache: Map<string, WorkPattern[]> = new Map();
  private isAnalyzing = false;

  constructor(userId: string = 'default') {
    super();
    
    this.userProfile = this.initializeUserProfile(userId);
    this.startPeriodicAnalysis();
  }

  /**
   * Initialize user profile with defaults
   */
  private initializeUserProfile(userId: string): UserProfile {
    return {
      userId,
      preferences: {
        preferredProjects: [],
        preferredTechnologies: [],
        commandFrequency: new Map(),
        timePreferences: [],
        verbosityLevel: 'standard',
        confirmationLevel: 'risky_only'
      },
      workPatterns: [],
      behaviorMetrics: {
        totalInteractions: 0,
        successRate: 0.8,
        averageSessionLength: 0,
        commandComplexity: 0.5,
        errorRecoveryRate: 0.7,
        learningVelocity: 0.5,
        adaptationSpeed: 0.6
      },
      personalizedWeights: {
        speechQualityTolerance: 0.7,
        ambiguityTolerance: 0.6,
        contextualRelevanceWeight: 0.8,
        recencyBias: 0.7,
        technologyBias: new Map(),
        commandSpecificWeights: new Map()
      },
      lastUpdated: Date.now()
    };
  }

  /**
   * Record a new voice interaction
   */
  async recordInteraction(
    interaction: VoiceInteraction,
    nlpResult: NLPResult,
    projectMatches: ProjectMatch[],
    success: boolean,
    executionTime: number
  ): Promise<void> {
    // Add to history
    this.interactionHistory.push(interaction);
    
    // Update session data
    this.updateSessionData(interaction, nlpResult, success, executionTime);
    
    // Update user preferences
    await this.updatePreferences(interaction, nlpResult, projectMatches, success);
    
    // Update behavior metrics
    this.updateBehaviorMetrics(interaction, success, executionTime);
    
    // Trigger pattern analysis if enough new data
    if (this.interactionHistory.length % 10 === 0) {
      this.analyzePatterns();
    }

    this.emit('interactionRecorded', {
      interaction,
      profileUpdated: true,
      newPatterns: this.userProfile.workPatterns.length
    });
  }

  /**
   * Get personalized weights for confidence scoring
   */
  getPersonalizedWeights(): PersonalizedWeights {
    return { ...this.userProfile.personalizedWeights };
  }

  /**
   * Get project recommendations based on context
   */
  async getProjectRecommendations(
    context: string,
    currentTime: Date = new Date(),
    limit: number = 5
  ): Promise<ProjectPreference[]> {
    const recommendations: ProjectPreference[] = [];
    
    // Time-based recommendations
    const timeBasedProjects = this.getTimeBasedRecommendations(currentTime);
    recommendations.push(...timeBasedProjects);
    
    // Frequency-based recommendations
    const frequentProjects = this.getFrequentlyAccessedProjects();
    recommendations.push(...frequentProjects);
    
    // Context-based recommendations
    const contextProjects = this.getContextBasedRecommendations(context);
    recommendations.push(...contextProjects);
    
    // Remove duplicates and sort by combined score
    const uniqueRecommendations = this.deduplicateAndScore(recommendations);
    
    return uniqueRecommendations.slice(0, limit);
  }

  /**
   * Analyze user patterns and generate insights
   */
  async analyzePatterns(): Promise<WorkPattern[]> {
    if (this.isAnalyzing) return this.userProfile.workPatterns;
    
    this.isAnalyzing = true;
    
    try {
      const patterns: WorkPattern[] = [];
      
      // Analyze daily routines
      patterns.push(...this.analyzeDailyRoutines());
      
      // Analyze project switching patterns
      patterns.push(...this.analyzeProjectSwitching());
      
      // Analyze technology focus patterns
      patterns.push(...this.analyzeTechnologyFocus());
      
      // Analyze command sequences
      patterns.push(...this.analyzeCommandSequences());
      
      // Analyze error patterns
      patterns.push(...this.analyzeErrorPatterns());
      
      // Update user profile
      this.userProfile.workPatterns = patterns;
      this.userProfile.lastUpdated = Date.now();
      
      this.emit('patternsAnalyzed', {
        patternCount: patterns.length,
        newPatterns: patterns.filter(p => p.confidence > 0.8).length
      });
      
      return patterns;
      
    } finally {
      this.isAnalyzing = false;
    }
  }

  /**
   * Generate personalization recommendations
   */
  async generateRecommendations(): Promise<PersonalizationRecommendation[]> {
    const recommendations: PersonalizationRecommendation[] = [];
    
    // Analyze command usage patterns
    const commandRecommendations = this.analyzeCommandUsage();
    recommendations.push(...commandRecommendations);
    
    // Analyze workflow efficiency
    const workflowRecommendations = this.analyzeWorkflowEfficiency();
    recommendations.push(...workflowRecommendations);
    
    // Analyze error patterns for training suggestions
    const trainingRecommendations = this.analyzeTrainingNeeds();
    recommendations.push(...trainingRecommendations);
    
    // Analyze preference adjustments
    const preferenceRecommendations = this.analyzePreferenceAdjustments();
    recommendations.push(...preferenceRecommendations);
    
    return recommendations.sort((a, b) => b.impact - a.impact);
  }

  /**
   * Update session data
   */
  private updateSessionData(
    interaction: VoiceInteraction,
    nlpResult: NLPResult,
    success: boolean,
    executionTime: number
  ): void {
    const sessionId = this.getCurrentSessionId();
    let session = this.sessionData.get(sessionId);
    
    if (!session) {
      session = {
        sessionId,
        startTime: Date.now(),
        interactions: [],
        projects: new Set(),
        commands: new Set(),
        totalTime: 0,
        successCount: 0,
        errorCount: 0
      };
      this.sessionData.set(sessionId, session);
    }
    
    session.interactions.push(interaction);
    session.totalTime += executionTime;
    
    if (success) {
      session.successCount++;
    } else {
      session.errorCount++;
    }
    
    // Track projects and commands
    if (interaction.matchedProjects) {
      interaction.matchedProjects.forEach(p => session.projects.add(p.id));
    }
    
    if (nlpResult.intent) {
      session.commands.add(nlpResult.intent.name);
    }
  }

  /**
   * Update user preferences based on interaction
   */
  private async updatePreferences(
    interaction: VoiceInteraction,
    nlpResult: NLPResult,
    projectMatches: ProjectMatch[],
    success: boolean
  ): Promise<void> {
    // Update command frequency
    if (nlpResult.intent) {
      const currentFreq = this.userProfile.preferences.commandFrequency.get(nlpResult.intent.name) || 0;
      this.userProfile.preferences.commandFrequency.set(nlpResult.intent.name, currentFreq + 1);
    }
    
    // Update project preferences
    if (success && projectMatches.length > 0) {
      const topMatch = projectMatches[0];
      await this.updateProjectPreference(topMatch.project.id, success);
    }
    
    // Update technology preferences
    for (const entity of nlpResult.entities) {
      if (entity.type === 'technology') {
        await this.updateTechnologyPreference(entity.value, success);
      }
    }
    
    // Adapt verbosity based on user behavior
    this.adaptVerbosityLevel(interaction, success);
  }

  /**
   * Update behavior metrics
   */
  private updateBehaviorMetrics(
    interaction: VoiceInteraction,
    success: boolean,
    executionTime: number
  ): void {
    const metrics = this.userProfile.behaviorMetrics;
    
    // Update total interactions
    metrics.totalInteractions++;
    
    // Update success rate (exponential moving average)
    const alpha = 0.1;
    metrics.successRate = metrics.successRate * (1 - alpha) + (success ? 1 : 0) * alpha;
    
    // Update command complexity
    const complexity = this.calculateCommandComplexity(interaction);
    metrics.commandComplexity = metrics.commandComplexity * (1 - alpha) + complexity * alpha;
    
    // Update learning velocity (how quickly user improves)
    if (metrics.totalInteractions > 10) {
      const recentSuccessRate = this.calculateRecentSuccessRate();
      const improvement = recentSuccessRate - metrics.successRate;
      metrics.learningVelocity = metrics.learningVelocity * 0.9 + improvement * 0.1;
    }
  }

  /**
   * Analyze daily routines
   */
  private analyzeDailyRoutines(): WorkPattern[] {
    const patterns: WorkPattern[] = [];
    const timeSlots = new Map<string, InteractionCount>();
    
    // Group interactions by time slots
    for (const interaction of this.interactionHistory) {
      const date = new Date(interaction.timestamp);
      const hour = date.getHours();
      const timeSlot = this.getTimeSlot(hour);
      
      if (!timeSlots.has(timeSlot)) {
        timeSlots.set(timeSlot, { count: 0, actions: new Set() });
      }
      
      const slot = timeSlots.get(timeSlot)!;
      slot.count++;
      if (interaction.intent) {
        slot.actions.add(interaction.intent);
      }
    }
    
    // Create patterns for significant time slots
    for (const [timeSlot, data] of timeSlots) {
      if (data.count >= 5) { // Minimum threshold
        const confidence = Math.min(data.count / this.interactionHistory.length * 10, 1.0);
        
        if (confidence > 0.3) {
          patterns.push({
            patternType: PatternType.DAILY_ROUTINE,
            timeRange: this.parseTimeSlot(timeSlot),
            frequency: data.count,
            confidence,
            associatedActions: Array.from(data.actions),
            contextFactors: [`time_slot:${timeSlot}`]
          });
        }
      }
    }
    
    return patterns;
  }

  /**
   * Analyze project switching patterns
   */
  private analyzeProjectSwitching(): WorkPattern[] {
    const patterns: WorkPattern[] = [];
    const transitions = new Map<string, number>();
    
    let lastProject: string | null = null;
    
    for (const interaction of this.interactionHistory) {
      if (interaction.matchedProjects && interaction.matchedProjects.length > 0) {
        const currentProject = interaction.matchedProjects[0].id;
        
        if (lastProject && lastProject !== currentProject) {
          const transition = `${lastProject}->${currentProject}`;
          transitions.set(transition, (transitions.get(transition) || 0) + 1);
        }
        
        lastProject = currentProject;
      }
    }
    
    // Create patterns for frequent transitions
    for (const [transition, count] of transitions) {
      if (count >= 3) {
        const confidence = Math.min(count / this.interactionHistory.length * 20, 1.0);
        
        patterns.push({
          patternType: PatternType.PROJECT_SWITCHING,
          timeRange: { startHour: 0, endHour: 23, frequency: 'daily' },
          frequency: count,
          confidence,
          associatedActions: ['project_switch'],
          contextFactors: [`transition:${transition}`]
        });
      }
    }
    
    return patterns;
  }

  /**
   * Analyze technology focus patterns
   */
  private analyzeTechnologyFocus(): WorkPattern[] {
    const patterns: WorkPattern[] = [];
    const techUsage = new Map<string, TechUsageData>();
    
    for (const interaction of this.interactionHistory) {
      if (interaction.entities) {
        for (const entity of interaction.entities) {
          if (entity.type === 'technology') {
            if (!techUsage.has(entity.value)) {
              techUsage.set(entity.value, {
                count: 0,
                sessions: new Set(),
                timeSpread: []
              });
            }
            
            const data = techUsage.get(entity.value)!;
            data.count++;
            data.sessions.add(this.getCurrentSessionId());
            data.timeSpread.push(interaction.timestamp);
          }
        }
      }
    }
    
    // Create patterns for focused technologies
    for (const [tech, data] of techUsage) {
      if (data.count >= 5 && data.sessions.size >= 2) {
        const confidence = Math.min((data.count * data.sessions.size) / 50, 1.0);
        
        patterns.push({
          patternType: PatternType.TECHNOLOGY_FOCUS,
          timeRange: this.calculateTimeRange(data.timeSpread),
          frequency: data.count,
          confidence,
          associatedActions: ['technology_work'],
          contextFactors: [`technology:${tech}`]
        });
      }
    }
    
    return patterns;
  }

  /**
   * Analyze command sequences
   */
  private analyzeCommandSequences(): WorkPattern[] {
    const patterns: WorkPattern[] = [];
    const sequences = new Map<string, number>();
    
    for (let i = 0; i < this.interactionHistory.length - 1; i++) {
      const current = this.interactionHistory[i];
      const next = this.interactionHistory[i + 1];
      
      if (current.intent && next.intent) {
        const sequence = `${current.intent}->${next.intent}`;
        sequences.set(sequence, (sequences.get(sequence) || 0) + 1);
      }
    }
    
    // Create patterns for frequent sequences
    for (const [sequence, count] of sequences) {
      if (count >= 3) {
        const confidence = Math.min(count / this.interactionHistory.length * 10, 1.0);
        
        patterns.push({
          patternType: PatternType.COMMAND_SEQUENCE,
          timeRange: { startHour: 0, endHour: 23, frequency: 'irregular' },
          frequency: count,
          confidence,
          associatedActions: sequence.split('->'),
          contextFactors: [`sequence:${sequence}`]
        });
      }
    }
    
    return patterns;
  }

  /**
   * Analyze error patterns
   */
  private analyzeErrorPatterns(): WorkPattern[] {
    const patterns: WorkPattern[] = [];
    const errorTypes = new Map<string, ErrorData>();
    
    for (const interaction of this.interactionHistory) {
      if (!interaction.success && interaction.actionTaken) {
        const errorType = this.classifyError(interaction);
        
        if (!errorTypes.has(errorType)) {
          errorTypes.set(errorType, {
            count: 0,
            contexts: new Set(),
            recoveryActions: new Set()
          });
        }
        
        const data = errorTypes.get(errorType)!;
        data.count++;
        data.contexts.add(interaction.intent || 'unknown');
        
        // Look for recovery actions in subsequent interactions
        const nextInteraction = this.getNextInteraction(interaction.timestamp);
        if (nextInteraction && nextInteraction.success) {
          data.recoveryActions.add(nextInteraction.intent || 'retry');
        }
      }
    }
    
    // Create patterns for recurring errors
    for (const [errorType, data] of errorTypes) {
      if (data.count >= 3) {
        const confidence = Math.min(data.count / 10, 1.0);
        
        patterns.push({
          patternType: PatternType.ERROR_PATTERN,
          timeRange: { startHour: 0, endHour: 23, frequency: 'irregular' },
          frequency: data.count,
          confidence,
          associatedActions: Array.from(data.recoveryActions),
          contextFactors: [`error_type:${errorType}`, ...Array.from(data.contexts)]
        });
      }
    }
    
    return patterns;
  }

  /**
   * Get time-based recommendations
   */
  private getTimeBasedRecommendations(currentTime: Date): ProjectPreference[] {
    const recommendations: ProjectPreference[] = [];
    const currentHour = currentTime.getHours();
    const dayOfWeek = currentTime.getDay();
    
    // Find patterns that match current time
    for (const pattern of this.userProfile.workPatterns) {
      if (pattern.patternType === PatternType.DAILY_ROUTINE &&
          currentHour >= pattern.timeRange.startHour &&
          currentHour <= pattern.timeRange.endHour) {
        
        // Extract project recommendations from pattern context
        const projectIds = this.extractProjectsFromPattern(pattern);
        
        for (const projectId of projectIds) {
          recommendations.push({
            projectId,
            accessFrequency: pattern.frequency,
            lastAccessed: Date.now(),
            userRating: pattern.confidence * 5,
            contextTags: [`time_pattern:${pattern.patternType}`]
          });
        }
      }
    }
    
    return recommendations;
  }

  /**
   * Helper methods
   */
  private getTimeSlot(hour: number): string {
    if (hour < 6) return 'early_morning';
    if (hour < 12) return 'morning';
    if (hour < 18) return 'afternoon';
    if (hour < 22) return 'evening';
    return 'night';
  }

  private parseTimeSlot(timeSlot: string): TimeRange {
    const ranges = {
      'early_morning': { startHour: 0, endHour: 6 },
      'morning': { startHour: 6, endHour: 12 },
      'afternoon': { startHour: 12, endHour: 18 },
      'evening': { startHour: 18, endHour: 22 },
      'night': { startHour: 22, endHour: 24 }
    };
    
    return { ...ranges[timeSlot], frequency: 'daily' as const };
  }

  private getCurrentSessionId(): string {
    const now = Date.now();
    const sessionWindow = 30 * 60 * 1000; // 30 minutes
    return Math.floor(now / sessionWindow).toString();
  }

  private calculateCommandComplexity(interaction: VoiceInteraction): number {
    let complexity = 0.5; // Base complexity
    
    // Add complexity for entities
    if (interaction.entities && interaction.entities.length > 0) {
      complexity += interaction.entities.length * 0.1;
    }
    
    // Add complexity for transcript length
    const wordCount = interaction.transcript.split(' ').length;
    complexity += Math.min(wordCount / 20, 0.3);
    
    return Math.min(complexity, 1.0);
  }

  private calculateRecentSuccessRate(): number {
    const recentInteractions = this.interactionHistory.slice(-20);
    if (recentInteractions.length === 0) return 0.8;
    
    const successes = recentInteractions.filter(i => i.success).length;
    return successes / recentInteractions.length;
  }

  private startPeriodicAnalysis(): void {
    setInterval(() => {
      if (this.interactionHistory.length > 0) {
        this.analyzePatterns();
      }
    }, 5 * 60 * 1000); // Every 5 minutes
  }

  // Additional helper methods and interfaces would be implemented here...
  private getFrequentlyAccessedProjects(): ProjectPreference[] { return []; }
  private getContextBasedRecommendations(context: string): ProjectPreference[] { return []; }
  private deduplicateAndScore(recommendations: ProjectPreference[]): ProjectPreference[] { return recommendations; }
  private analyzeCommandUsage(): PersonalizationRecommendation[] { return []; }
  private analyzeWorkflowEfficiency(): PersonalizationRecommendation[] { return []; }
  private analyzeTrainingNeeds(): PersonalizationRecommendation[] { return []; }
  private analyzePreferenceAdjustments(): PersonalizationRecommendation[] { return []; }
  private updateProjectPreference(projectId: string, success: boolean): Promise<void> { return Promise.resolve(); }
  private updateTechnologyPreference(technology: string, success: boolean): Promise<void> { return Promise.resolve(); }
  private adaptVerbosityLevel(interaction: VoiceInteraction, success: boolean): void { }
  private calculateTimeRange(timestamps: number[]): TimeRange { return { startHour: 9, endHour: 17, frequency: 'daily' }; }
  private classifyError(interaction: VoiceInteraction): string { return 'unknown_error'; }
  private getNextInteraction(timestamp: number): VoiceInteraction | null { return null; }
  private extractProjectsFromPattern(pattern: WorkPattern): string[] { return []; }
}

// Supporting interfaces
interface SessionData {
  sessionId: string;
  startTime: number;
  interactions: VoiceInteraction[];
  projects: Set<string>;
  commands: Set<string>;
  totalTime: number;
  successCount: number;
  errorCount: number;
}

interface InteractionCount {
  count: number;
  actions: Set<string>;
}

interface TechUsageData {
  count: number;
  sessions: Set<string>;
  timeSpread: number[];
}

interface ErrorData {
  count: number;
  contexts: Set<string>;
  recoveryActions: Set<string>;
}