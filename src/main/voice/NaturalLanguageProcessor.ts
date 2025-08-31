import { EventEmitter } from 'events';

export interface Intent {
  name: string;
  confidence: number;
  category: IntentCategory;
  action: string;
  description: string;
  requiredEntities: string[];
  optionalEntities: string[];
}

export interface Entity {
  type: EntityType;
  value: string;
  raw: string;
  confidence: number;
  startIndex: number;
  endIndex: number;
  metadata?: Record<string, any>;
}

export interface NLPResult {
  originalText: string;
  normalizedText: string;
  intent: Intent | null;
  entities: Entity[];
  confidence: number;
  processingTime: number;
  alternatives: Array<{
    intent: Intent;
    confidence: number;
  }>;
}

export enum IntentCategory {
  PROJECT_NAVIGATION = 'project_navigation',
  FILE_OPERATIONS = 'file_operations',
  PROJECT_ANALYSIS = 'project_analysis',
  MAINTENANCE = 'maintenance',
  CONFIGURATION = 'configuration',
  HELP = 'help',
  UNKNOWN = 'unknown'
}

export enum EntityType {
  PROJECT_NAME = 'project_name',
  FILE_NAME = 'file_name',
  DIRECTORY_PATH = 'directory_path',
  TECHNOLOGY = 'technology',
  DEPENDENCY = 'dependency',
  VERSION = 'version',
  STATUS = 'status',
  TIME_PERIOD = 'time_period',
  NUMBER = 'number',
  ACTION = 'action',
  QUERY_TYPE = 'query_type'
}

export class NaturalLanguageProcessor extends EventEmitter {
  private intentPatterns: Map<string, IntentPattern[]> = new Map();
  private entityPatterns: Map<EntityType, EntityPattern[]> = new Map();
  private vocabularyCache: Map<string, string[]> = new Map();
  private isInitialized = false;

  constructor() {
    super();
    this.initializePatterns();
  }

  /**
   * Initialize intent and entity patterns
   */
  private initializePatterns(): void {
    this.setupIntentPatterns();
    this.setupEntityPatterns();
    this.setupVocabulary();
    this.isInitialized = true;
  }

  /**
   * Set up intent recognition patterns
   */
  private setupIntentPatterns(): void {
    // Project Navigation Intents
    this.addIntentPattern('open_project', IntentCategory.PROJECT_NAVIGATION, [
      /(?:open|load|start|launch)\s+(?:project|the\s+project)?\s*([a-zA-Z0-9\-_\s]+)/i,
      /(?:switch|go)\s+to\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)/i,
      /show\s+me\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)/i
    ], ['project_name'], []);

    this.addIntentPattern('list_projects', IntentCategory.PROJECT_NAVIGATION, [
      /(?:list|show|display)\s+(?:all\s+)?projects/i,
      /what\s+projects\s+(?:do\s+)?(?:i\s+)?have/i,
      /show\s+my\s+projects/i
    ], [], ['query_type']);

    this.addIntentPattern('find_project', IntentCategory.PROJECT_NAVIGATION, [
      /(?:find|search|locate)\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)/i,
      /where\s+is\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)/i
    ], ['project_name'], ['technology']);

    // File Operations Intents
    this.addIntentPattern('open_file', IntentCategory.FILE_OPERATIONS, [
      /(?:open|edit|view)\s+(?:file)?\s*([a-zA-Z0-9\-_\/\\\.\s]+)/i,
      /show\s+me\s+(?:the\s+)?file\s*([a-zA-Z0-9\-_\/\\\.\s]+)/i
    ], ['file_name'], ['project_name']);

    this.addIntentPattern('find_files', IntentCategory.FILE_OPERATIONS, [
      /(?:find|search|locate)\s+files?\s+(?:with|containing|named)?\s*([a-zA-Z0-9\-_\.\s]+)/i,
      /what\s+files\s+(?:do\s+)?(?:i\s+)?have\s+(?:with|containing)?\s*([a-zA-Z0-9\-_\.\s]+)/i
    ], ['file_name'], ['project_name', 'technology']);

    this.addIntentPattern('show_recent_files', IntentCategory.FILE_OPERATIONS, [
      /(?:show|list)\s+recent\s+files/i,
      /what\s+files\s+(?:have\s+)?(?:i\s+)?(?:been\s+)?(?:working\s+on|modified)\s+recently/i
    ], [], ['time_period', 'project_name']);

    // Project Analysis Intents
    this.addIntentPattern('analyze_project', IntentCategory.PROJECT_ANALYSIS, [
      /(?:analyze|examine|inspect)\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)/i,
      /what\s+(?:technologies|languages|frameworks)\s+(?:does|are\s+in)\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)/i,
      /tell\s+me\s+about\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)/i
    ], ['project_name'], ['query_type']);

    this.addIntentPattern('show_dependencies', IntentCategory.PROJECT_ANALYSIS, [
      /(?:show|list|display)\s+(?:the\s+)?dependencies\s+(?:of|for)?\s*([a-zA-Z0-9\-_\s]+)?/i,
      /what\s+(?:dependencies|packages|libraries)\s+(?:does|are\s+in)\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)?/i
    ], [], ['project_name', 'dependency']);

    this.addIntentPattern('check_status', IntentCategory.PROJECT_ANALYSIS, [
      /(?:check|show)\s+(?:the\s+)?status\s+(?:of)?\s*([a-zA-Z0-9\-_\s]+)?/i,
      /(?:how|what)\s+is\s+(?:the\s+)?(?:status|condition)\s+of\s+(?:project)?\s*([a-zA-Z0-9\-_\s]+)?/i
    ], [], ['project_name']);

    // Maintenance Intents
    this.addIntentPattern('scan_projects', IntentCategory.MAINTENANCE, [
      /(?:scan|refresh|update)\s+(?:all\s+)?projects/i,
      /(?:re)?scan\s+(?:for\s+)?(?:new\s+)?projects/i,
      /update\s+(?:the\s+)?(?:project\s+)?inventory/i
    ], [], ['directory_path']);

    this.addIntentPattern('check_updates', IntentCategory.MAINTENANCE, [
      /(?:check|look)\s+for\s+updates/i,
      /(?:are\s+there\s+)?(?:any\s+)?(?:new\s+)?updates\s+available/i,
      /update\s+dependencies/i
    ], [], ['project_name', 'dependency']);

    // Configuration Intents
    this.addIntentPattern('change_settings', IntentCategory.CONFIGURATION, [
      /(?:change|update|modify)\s+(?:the\s+)?settings/i,
      /configure\s+(?:the\s+)?(?:app|application)/i,
      /open\s+(?:the\s+)?settings/i
    ], [], ['action']);

    // Help Intents
    this.addIntentPattern('get_help', IntentCategory.HELP, [
      /(?:help|assist|support)/i,
      /what\s+can\s+(?:you|i)\s+do/i,
      /how\s+(?:do\s+i|to)\s+([a-zA-Z0-9\-_\s]+)/i
    ], [], ['action']);
  }

  /**
   * Set up entity recognition patterns
   */
  private setupEntityPatterns(): void {
    // Project Name Entity
    this.addEntityPattern(EntityType.PROJECT_NAME, [
      /(?:project\s+)?([a-zA-Z0-9\-_]+(?:\s+[a-zA-Z0-9\-_]+)*)/i,
      /"([^"]+)"/i,
      /'([^']+)'/i
    ]);

    // File Name Entity
    this.addEntityPattern(EntityType.FILE_NAME, [
      /([a-zA-Z0-9\-_]+\.[a-zA-Z]{1,4})/i,
      /file\s+([a-zA-Z0-9\-_\/\\\.\s]+)/i,
      /"([^"]+\.[a-zA-Z]{1,4})"/i
    ]);

    // Directory Path Entity
    this.addEntityPattern(EntityType.DIRECTORY_PATH, [
      /(?:directory|folder|path)\s+([a-zA-Z0-9\-_\/\\:\.\s]+)/i,
      /([a-zA-Z]:[\/\\][a-zA-Z0-9\-_\/\\:\.\s]+)/i,
      /(\/[a-zA-Z0-9\-_\/\.\s]+)/i
    ]);

    // Technology Entity
    this.addEntityPattern(EntityType.TECHNOLOGY, [
      /(react|vue|angular|node|express|django|flask|spring|laravel|ruby|rails|python|javascript|typescript|java|csharp|php|go|rust)/i,
      /(html|css|sass|scss|less|webpack|vite|babel|eslint|prettier)/i
    ]);

    // Version Entity
    this.addEntityPattern(EntityType.VERSION, [
      /(v?\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9\-\.]+)?)/i,
      /version\s+([^\s]+)/i
    ]);

    // Number Entity
    this.addEntityPattern(EntityType.NUMBER, [
      /(\d+(?:\.\d+)?)/i,
      /(first|second|third|fourth|fifth|last)/i
    ]);

    // Time Period Entity
    this.addEntityPattern(EntityType.TIME_PERIOD, [
      /(today|yesterday|last\s+week|last\s+month|recent|recently)/i,
      /(\d+\s+(?:days?|weeks?|months?)\s+ago)/i
    ]);

    // Status Entity
    this.addEntityPattern(EntityType.STATUS, [
      /(active|inactive|completed|in\s+progress|pending|error|warning)/i
    ]);
  }

  /**
   * Set up vocabulary for better entity recognition
   */
  private setupVocabulary(): void {
    this.vocabularyCache.set('project_types', [
      'react', 'vue', 'angular', 'node', 'express', 'django', 'flask',
      'spring', 'laravel', 'ruby', 'rails', 'python', 'javascript',
      'typescript', 'java', 'csharp', 'php', 'go', 'rust'
    ]);

    this.vocabularyCache.set('file_extensions', [
      'js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cs', 'php', 'rb',
      'go', 'rs', 'html', 'css', 'scss', 'sass', 'json', 'xml', 'yml', 'yaml'
    ]);

    this.vocabularyCache.set('common_commands', [
      'open', 'close', 'show', 'hide', 'list', 'find', 'search',
      'analyze', 'check', 'update', 'scan', 'refresh', 'help'
    ]);
  }

  /**
   * Process natural language input
   */
  async processText(text: string): Promise<NLPResult> {
    const startTime = Date.now();
    
    // Normalize input text
    const normalizedText = this.normalizeText(text);
    
    // Extract intent
    const intentResult = this.extractIntent(normalizedText);
    
    // Extract entities
    const entities = this.extractEntities(normalizedText, intentResult.intent);
    
    // Calculate overall confidence
    const confidence = this.calculateOverallConfidence(intentResult, entities);
    
    const processingTime = Date.now() - startTime;

    const result: NLPResult = {
      originalText: text,
      normalizedText,
      intent: intentResult.intent,
      entities,
      confidence,
      processingTime,
      alternatives: intentResult.alternatives
    };

    this.emit('processed', result);
    return result;
  }

  /**
   * Normalize input text
   */
  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s\-_\.\/\\:]/g, ' ')
      .replace(/\s+/g, ' ');
  }

  /**
   * Extract intent from text
   */
  private extractIntent(text: string): {
    intent: Intent | null;
    alternatives: Array<{ intent: Intent; confidence: number }>;
  } {
    const matches: Array<{ intent: Intent; confidence: number }> = [];

    for (const [intentName, patterns] of this.intentPatterns) {
      for (const pattern of patterns) {
        const match = text.match(pattern.regex);
        if (match) {
          const confidence = this.calculateIntentConfidence(match, pattern);
          matches.push({
            intent: {
              name: intentName,
              confidence,
              category: pattern.category,
              action: pattern.action,
              description: pattern.description,
              requiredEntities: pattern.requiredEntities,
              optionalEntities: pattern.optionalEntities
            },
            confidence
          });
        }
      }
    }

    // Sort by confidence
    matches.sort((a, b) => b.confidence - a.confidence);

    return {
      intent: matches.length > 0 ? matches[0].intent : null,
      alternatives: matches.slice(1, 3) // Top 3 alternatives
    };
  }

  /**
   * Extract entities from text
   */
  private extractEntities(text: string, intent: Intent | null): Entity[] {
    const entities: Entity[] = [];

    for (const [entityType, patterns] of this.entityPatterns) {
      for (const pattern of patterns) {
        const matches = Array.from(text.matchAll(new RegExp(pattern.regex.source, 'gi')));
        
        for (const match of matches) {
          if (match[1]) { // Captured group
            const entity: Entity = {
              type: entityType,
              value: this.normalizeEntityValue(match[1], entityType),
              raw: match[1],
              confidence: this.calculateEntityConfidence(match, pattern, intent),
              startIndex: match.index || 0,
              endIndex: (match.index || 0) + match[0].length,
              metadata: this.extractEntityMetadata(match[1], entityType)
            };

            // Only add if confidence is above threshold
            if (entity.confidence > 0.5) {
              entities.push(entity);
            }
          }
        }
      }
    }

    // Remove duplicate entities
    return this.deduplicateEntities(entities);
  }

  /**
   * Normalize entity value
   */
  private normalizeEntityValue(value: string, type: EntityType): string {
    switch (type) {
      case EntityType.PROJECT_NAME:
        return value.trim().replace(/\s+/g, '-').toLowerCase();
      
      case EntityType.FILE_NAME:
        return value.trim();
      
      case EntityType.TECHNOLOGY:
        return value.toLowerCase();
      
      case EntityType.VERSION:
        return value.replace(/^v/, '');
      
      default:
        return value.trim();
    }
  }

  /**
   * Extract metadata for entities
   */
  private extractEntityMetadata(value: string, type: EntityType): Record<string, any> {
    const metadata: Record<string, any> = {};

    switch (type) {
      case EntityType.FILE_NAME:
        const extension = value.split('.').pop();
        if (extension) {
          metadata.extension = extension.toLowerCase();
          metadata.language = this.getLanguageFromExtension(extension);
        }
        break;

      case EntityType.VERSION:
        const versionMatch = value.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
        if (versionMatch) {
          metadata.major = parseInt(versionMatch[1]);
          metadata.minor = parseInt(versionMatch[2]);
          metadata.patch = versionMatch[3] ? parseInt(versionMatch[3]) : 0;
        }
        break;

      case EntityType.TIME_PERIOD:
        metadata.relative = this.parseTimeRelative(value);
        break;
    }

    return metadata;
  }

  /**
   * Calculate intent confidence
   */
  private calculateIntentConfidence(match: RegExpMatchArray, pattern: IntentPattern): number {
    let confidence = 0.8; // Base confidence

    // Boost confidence for exact matches
    if (match[0].length === match.input?.length) {
      confidence += 0.1;
    }

    // Boost confidence for specific patterns
    if (pattern.regex.source.includes('\\b')) {
      confidence += 0.05; // Word boundary patterns are more specific
    }

    return Math.min(confidence, 1.0);
  }

  /**
   * Calculate entity confidence
   */
  private calculateEntityConfidence(
    match: RegExpMatchArray,
    pattern: EntityPattern,
    intent: Intent | null
  ): number {
    let confidence = 0.7; // Base confidence

    // Boost confidence if entity is required by intent
    if (intent && intent.requiredEntities.includes(pattern.type)) {
      confidence += 0.2;
    }

    // Boost confidence for known vocabulary
    const vocabulary = this.vocabularyCache.get(pattern.type);
    if (vocabulary && vocabulary.includes(match[1].toLowerCase())) {
      confidence += 0.1;
    }

    return Math.min(confidence, 1.0);
  }

  /**
   * Calculate overall confidence
   */
  private calculateOverallConfidence(
    intentResult: { intent: Intent | null; alternatives: any[] },
    entities: Entity[]
  ): number {
    if (!intentResult.intent) {
      return 0.0;
    }

    let confidence = intentResult.intent.confidence;

    // Boost confidence if required entities are found
    const requiredEntities = intentResult.intent.requiredEntities;
    const foundRequiredEntities = entities.filter(e => 
      requiredEntities.includes(e.type)
    ).length;

    if (requiredEntities.length > 0) {
      const completeness = foundRequiredEntities / requiredEntities.length;
      confidence *= completeness;
    }

    // Boost confidence for high-quality entities
    const avgEntityConfidence = entities.length > 0 
      ? entities.reduce((sum, e) => sum + e.confidence, 0) / entities.length
      : 0.5;

    confidence = (confidence + avgEntityConfidence) / 2;

    return Math.min(confidence, 1.0);
  }

  /**
   * Remove duplicate entities
   */
  private deduplicateEntities(entities: Entity[]): Entity[] {
    const seen = new Set<string>();
    return entities.filter(entity => {
      const key = `${entity.type}:${entity.value}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  /**
   * Helper methods
   */
  private addIntentPattern(
    name: string,
    category: IntentCategory,
    regexes: RegExp[],
    requiredEntities: string[],
    optionalEntities: string[]
  ): void {
    const patterns = regexes.map(regex => ({
      regex,
      category,
      action: name,
      description: `Intent for ${name.replace('_', ' ')}`,
      requiredEntities,
      optionalEntities
    }));

    this.intentPatterns.set(name, patterns);
  }

  private addEntityPattern(type: EntityType, regexes: RegExp[]): void {
    const patterns = regexes.map(regex => ({
      regex,
      type
    }));

    this.entityPatterns.set(type, patterns);
  }

  private getLanguageFromExtension(extension: string): string {
    const languageMap: Record<string, string> = {
      'js': 'javascript',
      'ts': 'typescript',
      'jsx': 'javascript',
      'tsx': 'typescript',
      'py': 'python',
      'java': 'java',
      'cs': 'csharp',
      'php': 'php',
      'rb': 'ruby',
      'go': 'go',
      'rs': 'rust'
    };

    return languageMap[extension.toLowerCase()] || 'unknown';
  }

  private parseTimeRelative(value: string): number {
    const now = Date.now();
    const lowerValue = value.toLowerCase();

    if (lowerValue.includes('today')) return now - (24 * 60 * 60 * 1000);
    if (lowerValue.includes('yesterday')) return now - (2 * 24 * 60 * 60 * 1000);
    if (lowerValue.includes('week')) return now - (7 * 24 * 60 * 60 * 1000);
    if (lowerValue.includes('month')) return now - (30 * 24 * 60 * 60 * 1000);

    return now;
  }

  /**
   * Get supported intents
   */
  getSupportedIntents(): string[] {
    return Array.from(this.intentPatterns.keys());
  }

  /**
   * Get intent by name
   */
  getIntent(name: string): IntentPattern[] | undefined {
    return this.intentPatterns.get(name);
  }

  /**
   * Update vocabulary
   */
  updateVocabulary(type: string, words: string[]): void {
    this.vocabularyCache.set(type, words);
  }
}

// Supporting interfaces
interface IntentPattern {
  regex: RegExp;
  category: IntentCategory;
  action: string;
  description: string;
  requiredEntities: string[];
  optionalEntities: string[];
}

interface EntityPattern {
  regex: RegExp;
  type: EntityType;
}