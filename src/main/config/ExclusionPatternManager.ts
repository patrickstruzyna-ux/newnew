import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs-extra';
import * as os from 'os';

export interface ExclusionPattern {
  id: string;
  name: string;
  pattern: string;
  type: 'glob' | 'regex' | 'exact' | 'extension' | 'directory';
  scope: 'global' | 'project' | 'directory';
  enabled: boolean;
  caseSensitive: boolean;
  description?: string;
  tags: string[];
  createdAt: Date;
  lastUsed?: Date;
  usageCount: number;
  isBuiltIn: boolean;
}

export interface PatternSet {
  id: string;
  name: string;
  description: string;
  patterns: string[];
  category: 'development' | 'build' | 'cache' | 'logs' | 'temp' | 'system' | 'custom';
  enabled: boolean;
  isBuiltIn: boolean;
}

export interface PatternValidation {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
  performance: 'fast' | 'medium' | 'slow';
}

export interface MatchResult {
  matched: boolean;
  matchedBy: string[];
  performance: number;
  cacheHit: boolean;
}

export class ExclusionPatternManager extends EventEmitter {
  private patterns: Map<string, ExclusionPattern> = new Map();
  private patternSets: Map<string, PatternSet> = new Map();
  private configFilePath: string;
  private matchCache: Map<string, MatchResult> = new Map();
  private cacheSize = 1000;

  constructor(configFilePath?: string) {
    super();
    this.configFilePath = configFilePath || path.join(os.homedir(), '.project-inventory', 'exclusion-patterns.json');
    this.initializeDefaults();
  }

  /**
   * Initialize default exclusion patterns
   */
  private async initializeDefaults(): Promise<void> {
    // Default pattern sets
    const defaultSets: Omit<PatternSet, 'id'>[] = [
      {
        name: 'Node.js Development',
        description: 'Common exclusions for Node.js projects',
        patterns: ['node_modules', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*', '.npm', '.yarn'],
        category: 'development',
        enabled: true,
        isBuiltIn: true
      },
      {
        name: 'Build Artifacts',
        description: 'Generated build files and artifacts',
        patterns: ['dist', 'build', 'out', 'target', '*.o', '*.obj', '*.exe', '*.dll'],
        category: 'build',
        enabled: true,
        isBuiltIn: true
      },
      {
        name: 'Version Control',
        description: 'Version control system files',
        patterns: ['.git', '.svn', '.hg', '.bzr', 'CVS'],
        category: 'system',
        enabled: true,
        isBuiltIn: true
      },
      {
        name: 'IDE Files',
        description: 'IDE and editor configuration files',
        patterns: ['.vscode', '.idea', '*.swp', '*.swo', '*~', '.DS_Store', 'Thumbs.db'],
        category: 'development',
        enabled: true,
        isBuiltIn: true
      },
      {
        name: 'Cache and Temp',
        description: 'Temporary and cache files',
        patterns: ['*.tmp', '*.temp', '.cache', '.temp', '__pycache__', '*.pyc'],
        category: 'cache',
        enabled: true,
        isBuiltIn: true
      }
    ];

    // Add default pattern sets
    for (const setData of defaultSets) {
      const id = this.generateId();
      this.patternSets.set(id, { ...setData, id });
      
      // Add individual patterns
      for (const pattern of setData.patterns) {
        const patternId = this.generateId();
        this.patterns.set(patternId, {
          id: patternId,
          name: `${setData.name} - ${pattern}`,
          pattern,
          type: this.detectPatternType(pattern),
          scope: 'global',
          enabled: setData.enabled,
          caseSensitive: false,
          description: `From ${setData.name} set`,
          tags: [setData.category],
          createdAt: new Date(),
          usageCount: 0,
          isBuiltIn: true
        });
      }
    }

    await this.loadFromFile();
  }

  /**
   * Add exclusion pattern
   */
  async addPattern(pattern: Omit<ExclusionPattern, 'id' | 'createdAt' | 'usageCount' | 'isBuiltIn'>): Promise<string> {
    const validation = this.validatePattern(pattern.pattern, pattern.type);
    if (!validation.isValid) {
      throw new Error(`Invalid pattern: ${validation.errors.join(', ')}`);
    }

    const id = this.generateId();
    const fullPattern: ExclusionPattern = {
      ...pattern,
      id,
      createdAt: new Date(),
      usageCount: 0,
      isBuiltIn: false
    };

    this.patterns.set(id, fullPattern);
    await this.saveToFile();
    
    this.clearCache();
    this.emit('patternAdded', fullPattern);
    return id;
  }

  /**
   * Add pattern set
   */
  async addPatternSet(setData: Omit<PatternSet, 'id'>): Promise<string> {
    // Validate all patterns in the set
    for (const pattern of setData.patterns) {
      const validation = this.validatePattern(pattern, 'glob');
      if (!validation.isValid) {
        throw new Error(`Invalid pattern in set: ${pattern} - ${validation.errors.join(', ')}`);
      }
    }

    const id = this.generateId();
    const patternSet: PatternSet = { ...setData, id };
    
    this.patternSets.set(id, patternSet);
    
    // Add individual patterns
    for (const pattern of setData.patterns) {
      const patternId = this.generateId();
      this.patterns.set(patternId, {
        id: patternId,
        name: `${setData.name} - ${pattern}`,
        pattern,
        type: this.detectPatternType(pattern),
        scope: 'global',
        enabled: setData.enabled,
        caseSensitive: false,
        description: `From ${setData.name} set`,
        tags: [setData.category],
        createdAt: new Date(),
        usageCount: 0,
        isBuiltIn: false
      });
    }

    await this.saveToFile();
    this.clearCache();
    this.emit('patternSetAdded', patternSet);
    return id;
  }

  /**
   * Test if path matches exclusion patterns
   */
  shouldExclude(filePath: string, context?: { projectType?: string, scope?: string }): MatchResult {
    const cacheKey = `${filePath}:${JSON.stringify(context)}`;
    
    if (this.matchCache.has(cacheKey)) {
      const cached = this.matchCache.get(cacheKey)!;
      return { ...cached, cacheHit: true };
    }

    const startTime = Date.now();
    const matchedBy: string[] = [];
    
    // Get applicable patterns
    const applicablePatterns = Array.from(this.patterns.values())
      .filter(p => p.enabled)
      .filter(p => this.isPatternApplicable(p, context));

    // Test each pattern
    for (const pattern of applicablePatterns) {
      if (this.testPattern(filePath, pattern)) {
        matchedBy.push(pattern.name);
        pattern.usageCount++;
        pattern.lastUsed = new Date();
      }
    }

    const result: MatchResult = {
      matched: matchedBy.length > 0,
      matchedBy,
      performance: Date.now() - startTime,
      cacheHit: false
    };

    // Cache result
    if (this.matchCache.size >= this.cacheSize) {
      const firstKey = this.matchCache.keys().next().value;
      this.matchCache.delete(firstKey);
    }
    this.matchCache.set(cacheKey, result);

    return result;
  }

  /**
   * Validate exclusion pattern
   */
  validatePattern(pattern: string, type: ExclusionPattern['type']): PatternValidation {
    const errors: string[] = [];
    const warnings: string[] = [];
    const suggestions: string[] = [];

    if (!pattern || pattern.trim().length === 0) {
      errors.push('Pattern cannot be empty');
    }

    // Type-specific validation
    switch (type) {
      case 'regex':
        try {
          new RegExp(pattern);
        } catch (error) {
          errors.push(`Invalid regex pattern: ${error.message}`);
        }
        break;

      case 'glob':
        if (pattern.includes('***')) {
          warnings.push('Triple asterisks in glob patterns may cause performance issues');
        }
        break;

      case 'extension':
        if (!pattern.startsWith('.')) {
          suggestions.push('Extension patterns should start with a dot (e.g., .txt)');
        }
        break;
    }

    // Performance warnings
    let performance: 'fast' | 'medium' | 'slow' = 'fast';
    if (type === 'regex' || pattern.includes('**')) {
      performance = 'medium';
    }
    if (pattern.length > 100 || (type === 'regex' && pattern.includes('.*.*'))) {
      performance = 'slow';
      warnings.push('Complex patterns may impact scanning performance');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      suggestions,
      performance
    };
  }

  /**
   * Get all patterns
   */
  getAllPatterns(): ExclusionPattern[] {
    return Array.from(this.patterns.values());
  }

  /**
   * Get enabled patterns
   */
  getEnabledPatterns(): ExclusionPattern[] {
    return Array.from(this.patterns.values()).filter(p => p.enabled);
  }

  /**
   * Get patterns by category
   */
  getPatternsByCategory(category: string): ExclusionPattern[] {
    return Array.from(this.patterns.values()).filter(p => p.tags.includes(category));
  }

  /**
   * Update pattern
   */
  async updatePattern(id: string, updates: Partial<ExclusionPattern>): Promise<void> {
    const pattern = this.patterns.get(id);
    if (!pattern) {
      throw new Error(`Pattern with ID ${id} not found`);
    }

    if (pattern.isBuiltIn && !updates.enabled) {
      throw new Error('Built-in patterns cannot be modified, only enabled/disabled');
    }

    const updatedPattern = { ...pattern, ...updates };
    
    if (updates.pattern) {
      const validation = this.validatePattern(updatedPattern.pattern, updatedPattern.type);
      if (!validation.isValid) {
        throw new Error(`Invalid pattern update: ${validation.errors.join(', ')}`);
      }
    }

    this.patterns.set(id, updatedPattern);
    await this.saveToFile();
    this.clearCache();
    this.emit('patternUpdated', updatedPattern);
  }

  /**
   * Remove pattern
   */
  async removePattern(id: string): Promise<void> {
    const pattern = this.patterns.get(id);
    if (!pattern) {
      throw new Error(`Pattern with ID ${id} not found`);
    }

    if (pattern.isBuiltIn) {
      throw new Error('Built-in patterns cannot be removed');
    }

    this.patterns.delete(id);
    await this.saveToFile();
    this.clearCache();
    this.emit('patternRemoved', pattern);
  }

  /**
   * Test pattern against file path
   */
  private testPattern(filePath: string, pattern: ExclusionPattern): boolean {
    const targetPath = pattern.caseSensitive ? filePath : filePath.toLowerCase();
    const patternStr = pattern.caseSensitive ? pattern.pattern : pattern.pattern.toLowerCase();

    switch (pattern.type) {
      case 'exact':
        return targetPath === patternStr;

      case 'extension':
        return targetPath.endsWith(patternStr);

      case 'directory':
        return path.basename(targetPath) === patternStr || targetPath.includes(`/${patternStr}/`);

      case 'regex':
        try {
          const flags = pattern.caseSensitive ? '' : 'i';
          return new RegExp(pattern.pattern, flags).test(filePath);
        } catch {
          return false;
        }

      case 'glob':
      default:
        return this.matchGlob(targetPath, patternStr);
    }
  }

  /**
   * Simple glob matching
   */
  private matchGlob(path: string, pattern: string): boolean {
    // Convert glob to regex
    const regexPattern = pattern
      .replace(/\./g, '\\.')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    
    try {
      return new RegExp(`^${regexPattern}$`).test(path);
    } catch {
      return false;
    }
  }

  /**
   * Check if pattern is applicable to context
   */
  private isPatternApplicable(pattern: ExclusionPattern, context?: { projectType?: string, scope?: string }): boolean {
    if (!context) return true;
    
    if (pattern.scope === 'project' && context.scope !== 'project') {
      return false;
    }
    
    return true;
  }

  /**
   * Detect pattern type from string
   */
  private detectPatternType(pattern: string): ExclusionPattern['type'] {
    if (pattern.startsWith('.') && !pattern.includes('*') && !pattern.includes('/')) {
      return 'extension';
    }
    if (pattern.includes('*') || pattern.includes('?')) {
      return 'glob';
    }
    if (pattern.includes('^') || pattern.includes('$') || pattern.includes('[')) {
      return 'regex';
    }
    return 'exact';
  }

  /**
   * Clear match cache
   */
  private clearCache(): void {
    this.matchCache.clear();
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `pattern_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Export patterns
   */
  async exportPatterns(): Promise<string> {
    const data = {
      patterns: Array.from(this.patterns.values()),
      patternSets: Array.from(this.patternSets.values()),
      exported: new Date().toISOString(),
      version: '1.0'
    };
    return JSON.stringify(data, null, 2);
  }

  /**
   * Import patterns
   */
  async importPatterns(jsonData: string): Promise<void> {
    try {
      const data = JSON.parse(jsonData);
      
      if (data.patterns && Array.isArray(data.patterns)) {
        for (const pattern of data.patterns) {
          if (!pattern.isBuiltIn) {
            pattern.id = this.generateId();
            this.patterns.set(pattern.id, pattern);
          }
        }
      }
      
      if (data.patternSets && Array.isArray(data.patternSets)) {
        for (const set of data.patternSets) {
          if (!set.isBuiltIn) {
            set.id = this.generateId();
            this.patternSets.set(set.id, set);
          }
        }
      }
      
      await this.saveToFile();
      this.clearCache();
      this.emit('patternsImported');
    } catch (error) {
      throw new Error(`Failed to import patterns: ${error.message}`);
    }
  }

  /**
   * Get usage statistics
   */
  getUsageStatistics(): {
    totalPatterns: number;
    enabledPatterns: number;
    mostUsedPatterns: ExclusionPattern[];
    performanceMetrics: {
      averageMatchTime: number;
      cacheHitRate: number;
    };
  } {
    const patterns = Array.from(this.patterns.values());
    const enabled = patterns.filter(p => p.enabled);
    const mostUsed = patterns
      .sort((a, b) => b.usageCount - a.usageCount)
      .slice(0, 10);

    return {
      totalPatterns: patterns.length,
      enabledPatterns: enabled.length,
      mostUsedPatterns: mostUsed,
      performanceMetrics: {
        averageMatchTime: 0, // Would calculate from actual usage
        cacheHitRate: 0.85 // Would calculate from cache stats
      }
    };
  }

  // File operations
  private async loadFromFile(): Promise<void> {
    try {
      if (await fs.pathExists(this.configFilePath)) {
        const data = await fs.readJson(this.configFilePath);
        
        if (data.patterns) {
          for (const pattern of data.patterns) {
            if (!pattern.isBuiltIn) {
              this.patterns.set(pattern.id, pattern);
            }
          }
        }
        
        if (data.patternSets) {
          for (const set of data.patternSets) {
            if (!set.isBuiltIn) {
              this.patternSets.set(set.id, set);
            }
          }
        }
      }
    } catch (error) {
      console.warn('Failed to load exclusion patterns:', error);
    }
  }

  private async saveToFile(): Promise<void> {
    try {
      await fs.ensureDir(path.dirname(this.configFilePath));
      const data = {
        patterns: Array.from(this.patterns.values()).filter(p => !p.isBuiltIn),
        patternSets: Array.from(this.patternSets.values()).filter(s => !s.isBuiltIn),
        lastUpdated: new Date().toISOString()
      };
      await fs.writeJson(this.configFilePath, data, { spaces: 2 });
    } catch (error) {
      console.error('Failed to save exclusion patterns:', error);
      throw error;
    }
  }
}