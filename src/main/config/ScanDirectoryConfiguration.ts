import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs-extra';
import * as os from 'os';

export interface ScanDirectoryConfig {
  id: string;
  name: string;
  path: string;
  enabled: boolean;
  recursive: boolean;
  maxDepth: number;
  includeHidden: boolean;
  followSymlinks: boolean;
  excludePatterns: string[];
  includePatterns: string[];
  projectTypes: string[];
  scanInterval?: number; // in minutes, for auto-scan
  lastScanned?: Date;
  priority: 'high' | 'medium' | 'low';
  description?: string;
  tags: string[];
}

export interface DirectoryValidationResult {
  isValid: boolean;
  exists: boolean;
  accessible: boolean;
  readable: boolean;
  writable: boolean;
  issues: ValidationIssue[];
  warnings: ValidationWarning[];
  suggestions: string[];
  estimatedProjectCount: number;
  estimatedSize: number;
}

export interface ValidationIssue {
  type: 'access_denied' | 'not_found' | 'not_directory' | 'permission_error' | 'symlink_loop' | 'invalid_path';
  severity: 'error' | 'warning' | 'info';
  message: string;
  path: string;
  solution?: string;
}

export interface ValidationWarning {
  type: 'large_directory' | 'many_files' | 'slow_access' | 'network_path' | 'system_directory';
  message: string;
  path: string;
  recommendation: string;
}

export interface ScanConfigValidation {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  conflicts: ConfigConflict[];
  recommendations: string[];
}

export interface ConfigConflict {
  type: 'overlapping_paths' | 'conflicting_patterns' | 'duplicate_names' | 'circular_dependency';
  message: string;
  affectedConfigs: string[];
  resolution: string;
}

export interface DirectoryStats {
  totalSize: number;
  fileCount: number;
  directoryCount: number;
  averageFileSize: number;
  largestFiles: Array<{path: string, size: number}>;
  fileTypes: Map<string, number>;
  lastModified: Date;
  accessTime: Date;
}

export class ScanDirectoryConfiguration extends EventEmitter {
  private configs: Map<string, ScanDirectoryConfig> = new Map();
  private validationCache: Map<string, DirectoryValidationResult> = new Map();
  private statsCache: Map<string, DirectoryStats> = new Map();
  private configFilePath: string;
  private cacheTimeout = 5 * 60 * 1000; // 5 minutes
  private maxConfigs = 50;

  constructor(configFilePath?: string) {
    super();
    this.configFilePath = configFilePath || path.join(os.homedir(), '.project-inventory', 'scan-config.json');
    this.initializeDefaults();
  }

  /**
   * Initialize default scan configurations
   */
  private async initializeDefaults(): Promise<void> {
    const defaultConfigs: Omit<ScanDirectoryConfig, 'id'>[] = [
      {
        name: 'Home Projects',
        path: path.join(os.homedir(), 'Projects'),
        enabled: true,
        recursive: true,
        maxDepth: 3,
        includeHidden: false,
        followSymlinks: false,
        excludePatterns: ['node_modules', '.git', 'dist', 'build', '.vscode', '.idea'],
        includePatterns: [],
        projectTypes: ['all'],
        priority: 'high',
        description: 'Main projects directory in home folder',
        tags: ['personal', 'development']
      },
      {
        name: 'Documents Code',
        path: path.join(os.homedir(), 'Documents'),
        enabled: false,
        recursive: true,
        maxDepth: 2,
        includeHidden: false,
        followSymlinks: false,
        excludePatterns: ['*.tmp', '*.log', 'Temp'],
        includePatterns: ['*.js', '*.ts', '*.py', '*.java'],
        projectTypes: ['react', 'node', 'python'],
        priority: 'medium',
        description: 'Code files in Documents folder',
        tags: ['personal', 'backup']
      },
      {
        name: 'Desktop Quick Access',
        path: path.join(os.homedir(), 'Desktop'),
        enabled: true,
        recursive: false,
        maxDepth: 1,
        includeHidden: false,
        followSymlinks: true,
        excludePatterns: ['*.lnk', '*.url'],
        includePatterns: [],
        projectTypes: ['all'],
        priority: 'low',
        description: 'Quick project access from desktop',
        tags: ['quick-access', 'shortcuts']
      }
    ];

    // Add default configs if they don't exist
    for (const config of defaultConfigs) {
      const id = this.generateConfigId();
      const fullConfig: ScanDirectoryConfig = { ...config, id };
      
      // Only add if path exists
      if (await fs.pathExists(fullConfig.path)) {
        this.configs.set(id, fullConfig);
      }
    }

    await this.loadFromFile();
  }

  /**
   * Add new scan directory configuration
   */
  async addDirectory(config: Omit<ScanDirectoryConfig, 'id'>): Promise<string> {
    // Validate the configuration
    const validation = await this.validateDirectoryConfig(config);
    if (!validation.isValid) {
      throw new Error(`Invalid configuration: ${validation.errors.join(', ')}`);
    }

    // Check for conflicts
    const conflicts = this.checkForConflicts(config);
    if (conflicts.length > 0) {
      const errorMessages = conflicts.filter(c => c.type === 'overlapping_paths').map(c => c.message);
      if (errorMessages.length > 0) {
        throw new Error(`Configuration conflicts: ${errorMessages.join(', ')}`);
      }
    }

    const id = this.generateConfigId();
    const fullConfig: ScanDirectoryConfig = { ...config, id };
    
    this.configs.set(id, fullConfig);
    await this.saveToFile();
    
    this.emit('directoryAdded', fullConfig);
    return id;
  }

  /**
   * Update existing scan directory configuration
   */
  async updateDirectory(id: string, updates: Partial<ScanDirectoryConfig>): Promise<void> {
    const existingConfig = this.configs.get(id);
    if (!existingConfig) {
      throw new Error(`Configuration with ID ${id} not found`);
    }

    const updatedConfig = { ...existingConfig, ...updates, id };
    
    // Validate the updated configuration
    const validation = await this.validateDirectoryConfig(updatedConfig);
    if (!validation.isValid) {
      throw new Error(`Invalid configuration update: ${validation.errors.join(', ')}`);
    }

    this.configs.set(id, updatedConfig);
    await this.saveToFile();
    
    // Clear validation cache for this path
    this.validationCache.delete(updatedConfig.path);
    
    this.emit('directoryUpdated', updatedConfig);
  }

  /**
   * Remove scan directory configuration
   */
  async removeDirectory(id: string): Promise<void> {
    const config = this.configs.get(id);
    if (!config) {
      throw new Error(`Configuration with ID ${id} not found`);
    }

    this.configs.delete(id);
    await this.saveToFile();
    
    // Clear caches for this path
    this.validationCache.delete(config.path);
    this.statsCache.delete(config.path);
    
    this.emit('directoryRemoved', config);
  }

  /**
   * Get all scan directory configurations
   */
  getAllDirectories(): ScanDirectoryConfig[] {
    return Array.from(this.configs.values());
  }

  /**
   * Get enabled scan directory configurations
   */
  getEnabledDirectories(): ScanDirectoryConfig[] {
    return Array.from(this.configs.values()).filter(config => config.enabled);
  }

  /**
   * Get configuration by ID
   */
  getDirectory(id: string): ScanDirectoryConfig | undefined {
    return this.configs.get(id);
  }

  /**
   * Validate directory configuration
   */
  async validateDirectoryConfig(config: Omit<ScanDirectoryConfig, 'id'>): Promise<ScanConfigValidation> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const recommendations: string[] = [];

    // Basic validation
    if (!config.name || config.name.trim().length === 0) {
      errors.push('Configuration name is required');
    }

    if (!config.path || config.path.trim().length === 0) {
      errors.push('Directory path is required');
    }

    if (config.maxDepth < 0 || config.maxDepth > 10) {
      errors.push('Max depth must be between 0 and 10');
    }

    if (config.scanInterval && (config.scanInterval < 5 || config.scanInterval > 1440)) {
      warnings.push('Scan interval should be between 5 minutes and 24 hours');
    }

    // Path validation
    if (config.path) {
      const pathValidation = await this.validateDirectoryPath(config.path);
      if (!pathValidation.isValid) {
        errors.push(...pathValidation.issues.filter(i => i.severity === 'error').map(i => i.message));
        warnings.push(...pathValidation.issues.filter(i => i.severity === 'warning').map(i => i.message));
      }

      // Add specific recommendations
      if (pathValidation.estimatedProjectCount > 100) {
        recommendations.push('Consider increasing max depth limit for better performance');
      }

      if (pathValidation.estimatedSize > 10 * 1024 * 1024 * 1024) { // 10GB
        recommendations.push('Large directory detected - consider adding exclusion patterns');
      }
    }

    // Pattern validation
    for (const pattern of config.excludePatterns) {
      if (!this.isValidPattern(pattern)) {
        warnings.push(`Invalid exclude pattern: ${pattern}`);
      }
    }

    for (const pattern of config.includePatterns) {
      if (!this.isValidPattern(pattern)) {
        warnings.push(`Invalid include pattern: ${pattern}`);
      }
    }

    // Check for conflicts with existing configurations
    const conflicts = this.checkForConflicts(config);

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      conflicts,
      recommendations
    };
  }

  /**
   * Validate directory path
   */
  async validateDirectoryPath(dirPath: string): Promise<DirectoryValidationResult> {
    const cacheKey = dirPath;
    if (this.validationCache.has(cacheKey)) {
      return this.validationCache.get(cacheKey)!;
    }

    const result: DirectoryValidationResult = {
      isValid: false,
      exists: false,
      accessible: false,
      readable: false,
      writable: false,
      issues: [],
      warnings: [],
      suggestions: [],
      estimatedProjectCount: 0,
      estimatedSize: 0
    };

    try {
      // Check if path exists
      const exists = await fs.pathExists(dirPath);
      result.exists = exists;

      if (!exists) {
        result.issues.push({
          type: 'not_found',
          severity: 'error',
          message: `Directory does not exist: ${dirPath}`,
          path: dirPath,
          solution: 'Create the directory or choose an existing path'
        });
        return result;
      }

      // Check if it's actually a directory
      const stats = await fs.stat(dirPath);
      if (!stats.isDirectory()) {
        result.issues.push({
          type: 'not_directory',
          severity: 'error',
          message: `Path is not a directory: ${dirPath}`,
          path: dirPath,
          solution: 'Choose a directory path, not a file'
        });
        return result;
      }

      // Check accessibility
      try {
        await fs.access(dirPath, fs.constants.F_OK);
        result.accessible = true;
      } catch (error) {
        result.issues.push({
          type: 'access_denied',
          severity: 'error',
          message: `Cannot access directory: ${dirPath}`,
          path: dirPath,
          solution: 'Check directory permissions'
        });
        return result;
      }

      // Check read permissions
      try {
        await fs.access(dirPath, fs.constants.R_OK);
        result.readable = true;
      } catch (error) {
        result.issues.push({
          type: 'permission_error',
          severity: 'error',
          message: `Cannot read directory: ${dirPath}`,
          path: dirPath,
          solution: 'Grant read permissions to the directory'
        });
      }

      // Check write permissions (for metadata cache)
      try {
        await fs.access(dirPath, fs.constants.W_OK);
        result.writable = true;
      } catch (error) {
        result.warnings.push({
          type: 'permission_error',
          message: `Limited write access to directory: ${dirPath}`,
          path: dirPath,
          recommendation: 'Grant write permissions for optimal performance'
        });
      }

      // Estimate directory size and project count
      const estimation = await this.estimateDirectoryContents(dirPath);
      result.estimatedProjectCount = estimation.projectCount;
      result.estimatedSize = estimation.size;

      // Performance warnings
      if (estimation.size > 5 * 1024 * 1024 * 1024) { // 5GB
        result.warnings.push({
          type: 'large_directory',
          message: `Large directory detected: ${this.formatSize(estimation.size)}`,
          path: dirPath,
          recommendation: 'Consider adding exclusion patterns for better performance'
        });
      }

      if (estimation.fileCount > 10000) {
        result.warnings.push({
          type: 'many_files',
          message: `Many files detected: ${estimation.fileCount}`,
          path: dirPath,
          recommendation: 'Scanning may take longer than usual'
        });
      }

      // Network path warning
      if (this.isNetworkPath(dirPath)) {
        result.warnings.push({
          type: 'network_path',
          message: 'Network path detected',
          path: dirPath,
          recommendation: 'Network paths may have slower scan performance'
        });
      }

      // System directory warning
      if (this.isSystemDirectory(dirPath)) {
        result.warnings.push({
          type: 'system_directory',
          message: 'System directory detected',
          path: dirPath,
          recommendation: 'Be cautious when scanning system directories'
        });
      }

      result.isValid = result.exists && result.accessible && result.readable;

      // Add suggestions
      if (result.isValid) {
        result.suggestions.push('Directory is ready for scanning');
        if (!result.writable) {
          result.suggestions.push('Consider granting write permissions for metadata caching');
        }
        if (estimation.projectCount === 0) {
          result.suggestions.push('No obvious projects detected - ensure this is the correct directory');
        }
      }

    } catch (error) {
      result.issues.push({
        type: 'unknown',
        severity: 'error',
        message: `Validation error: ${error.message}`,
        path: dirPath
      });
    }

    // Cache the result
    this.validationCache.set(cacheKey, result);
    setTimeout(() => this.validationCache.delete(cacheKey), this.cacheTimeout);

    return result;
  }

  /**
   * Check for configuration conflicts
   */
  private checkForConflicts(newConfig: Omit<ScanDirectoryConfig, 'id'>): ConfigConflict[] {
    const conflicts: ConfigConflict[] = [];
    const existingConfigs = Array.from(this.configs.values());

    for (const existing of existingConfigs) {
      // Check for duplicate names
      if (existing.name === newConfig.name) {
        conflicts.push({
          type: 'duplicate_names',
          message: `Configuration name "${newConfig.name}" already exists`,
          affectedConfigs: [existing.id],
          resolution: 'Choose a different name'
        });
      }

      // Check for overlapping paths
      if (this.pathsOverlap(existing.path, newConfig.path)) {
        conflicts.push({
          type: 'overlapping_paths',
          message: `Path "${newConfig.path}" overlaps with existing configuration "${existing.name}"`,
          affectedConfigs: [existing.id],
          resolution: 'Choose a non-overlapping path or adjust recursion settings'
        });
      }

      // Check for conflicting patterns
      if (this.patternsConflict(existing, newConfig)) {
        conflicts.push({
          type: 'conflicting_patterns',
          message: `Include/exclude patterns conflict with "${existing.name}"`,
          affectedConfigs: [existing.id],
          resolution: 'Review and adjust pattern configurations'
        });
      }
    }

    return conflicts;
  }

  /**
   * Get directory statistics
   */
  async getDirectoryStats(dirPath: string): Promise<DirectoryStats> {
    const cacheKey = dirPath;
    if (this.statsCache.has(cacheKey)) {
      return this.statsCache.get(cacheKey)!;
    }

    const stats = await this.calculateDirectoryStats(dirPath);
    this.statsCache.set(cacheKey, stats);
    setTimeout(() => this.statsCache.delete(cacheKey), this.cacheTimeout);

    return stats;
  }

  /**
   * Test directory configuration
   */
  async testConfiguration(config: ScanDirectoryConfig): Promise<{
    isValid: boolean;
    testResults: any;
    performance: {
      scanTime: number;
      filesFound: number;
      projectsDetected: number;
    };
  }> {
    const startTime = Date.now();
    
    try {
      // Validate configuration
      const validation = await this.validateDirectoryConfig(config);
      
      // Perform test scan (limited)
      const testScanResults = await this.performTestScan(config);
      
      const scanTime = Date.now() - startTime;
      
      return {
        isValid: validation.isValid,
        testResults: {
          validation,
          scanResults: testScanResults
        },
        performance: {
          scanTime,
          filesFound: testScanResults.filesFound,
          projectsDetected: testScanResults.projectsDetected
        }
      };
      
    } catch (error) {
      return {
        isValid: false,
        testResults: { error: error.message },
        performance: {
          scanTime: Date.now() - startTime,
          filesFound: 0,
          projectsDetected: 0
        }
      };
    }
  }

  // Helper methods
  private generateConfigId(): string {
    return `scan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private isValidPattern(pattern: string): boolean {
    try {
      // Test if pattern is a valid glob pattern
      // This is a simplified check - in practice, you'd use a proper glob library
      return pattern.length > 0 && !pattern.includes('***');
    } catch {
      return false;
    }
  }

  private pathsOverlap(path1: string, path2: string): boolean {
    const normalized1 = path.resolve(path1);
    const normalized2 = path.resolve(path2);
    
    return normalized1.startsWith(normalized2) || normalized2.startsWith(normalized1);
  }

  private patternsConflict(config1: any, config2: any): boolean {
    // Simplified conflict detection
    const patterns1 = [...config1.includePatterns, ...config1.excludePatterns];
    const patterns2 = [...config2.includePatterns, ...config2.excludePatterns];
    
    return patterns1.some(p1 => patterns2.some(p2 => p1 === p2));
  }

  private async estimateDirectoryContents(dirPath: string): Promise<{
    size: number;
    fileCount: number;
    projectCount: number;
  }> {
    try {
      const stats = await fs.stat(dirPath);
      
      // Quick estimation based on directory stats
      // In practice, this would sample the directory
      return {
        size: stats.size * 100, // Rough estimate
        fileCount: 100, // Placeholder
        projectCount: 5 // Placeholder
      };
    } catch {
      return { size: 0, fileCount: 0, projectCount: 0 };
    }
  }

  private async calculateDirectoryStats(dirPath: string): Promise<DirectoryStats> {
    // Placeholder implementation
    const stats = await fs.stat(dirPath);
    
    return {
      totalSize: stats.size,
      fileCount: 0,
      directoryCount: 0,
      averageFileSize: 0,
      largestFiles: [],
      fileTypes: new Map(),
      lastModified: stats.mtime,
      accessTime: stats.atime
    };
  }

  private async performTestScan(config: ScanDirectoryConfig): Promise<{
    filesFound: number;
    projectsDetected: number;
    errors: string[];
  }> {
    // Placeholder test scan implementation
    return {
      filesFound: 50,
      projectsDetected: 3,
      errors: []
    };
  }

  private isNetworkPath(dirPath: string): boolean {
    return dirPath.startsWith('\\\\') || dirPath.startsWith('//');
  }

  private isSystemDirectory(dirPath: string): boolean {
    const systemPaths = [
      '/System', '/usr', '/bin', '/sbin', '/etc',
      'C:\\Windows', 'C:\\Program Files', 'C:\\System Volume Information'
    ];
    
    return systemPaths.some(sysPath => 
      path.resolve(dirPath).toLowerCase().startsWith(sysPath.toLowerCase())
    );
  }

  private formatSize(bytes: number): string {
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let size = bytes;
    let unitIndex = 0;
    
    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }
    
    return `${size.toFixed(1)} ${units[unitIndex]}`;
  }

  // File operations
  private async loadFromFile(): Promise<void> {
    try {
      if (await fs.pathExists(this.configFilePath)) {
        const data = await fs.readJson(this.configFilePath);
        if (data.configs && Array.isArray(data.configs)) {
          this.configs.clear();
          for (const config of data.configs) {
            this.configs.set(config.id, config);
          }
        }
      }
    } catch (error) {
      console.warn('Failed to load scan configuration:', error);
    }
  }

  private async saveToFile(): Promise<void> {
    try {
      await fs.ensureDir(path.dirname(this.configFilePath));
      const data = {
        configs: Array.from(this.configs.values()),
        lastUpdated: new Date().toISOString()
      };
      await fs.writeJson(this.configFilePath, data, { spaces: 2 });
    } catch (error) {
      console.error('Failed to save scan configuration:', error);
      throw error;
    }
  }

  /**
   * Export configuration
   */
  async exportConfiguration(): Promise<string> {
    const data = {
      configs: Array.from(this.configs.values()),
      exported: new Date().toISOString(),
      version: '1.0'
    };
    return JSON.stringify(data, null, 2);
  }

  /**
   * Import configuration
   */
  async importConfiguration(jsonData: string): Promise<void> {
    try {
      const data = JSON.parse(jsonData);
      if (data.configs && Array.isArray(data.configs)) {
        // Validate each configuration before importing
        for (const config of data.configs) {
          const validation = await this.validateDirectoryConfig(config);
          if (validation.isValid) {
            config.id = this.generateConfigId(); // Generate new ID
            this.configs.set(config.id, config);
          }
        }
        await this.saveToFile();
        this.emit('configurationImported', data.configs.length);
      }
    } catch (error) {
      throw new Error(`Failed to import configuration: ${error.message}`);
    }
  }

  /**
   * Reset to defaults
   */
  async resetToDefaults(): Promise<void> {
    this.configs.clear();
    this.validationCache.clear();
    this.statsCache.clear();
    await this.initializeDefaults();
    this.emit('configurationReset');
  }

  /**
   * Get configuration summary
   */
  getConfigurationSummary(): {
    totalConfigurations: number;
    enabledConfigurations: number;
    totalPaths: number;
    estimatedProjectCount: number;
    lastUpdated?: Date;
  } {
    const configs = Array.from(this.configs.values());
    const enabled = configs.filter(c => c.enabled);
    
    return {
      totalConfigurations: configs.length,
      enabledConfigurations: enabled.length,
      totalPaths: configs.length,
      estimatedProjectCount: 0, // Would calculate from actual estimates
      lastUpdated: configs.length > 0 ? new Date() : undefined
    };
  }
}