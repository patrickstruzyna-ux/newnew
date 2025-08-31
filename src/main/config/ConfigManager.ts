import * as fs from 'fs-extra';
import * as path from 'path';
import { app } from 'electron';
import { AppConfig, VoiceSettings, VoiceProvider, AnalysisDepth, UpdateInterval } from '../../types';

export class ConfigManager {
  private configPath: string;
  private config: AppConfig;
  private defaultConfig: AppConfig;

  constructor(configPath?: string) {
    this.configPath = configPath || path.join(app.getPath('userData'), 'config.json');
    this.defaultConfig = this.getDefaultConfig();
    this.config = { ...this.defaultConfig };
  }

  /**
   * Initialize configuration by loading from file or creating default
   */
  async initialize(): Promise<void> {
    try {
      await this.loadConfig();
    } catch (error) {
      console.warn('Failed to load config, using defaults:', error);
      await this.saveConfig();
    }
  }

  /**
   * Get current configuration
   */
  getConfig(): AppConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  async updateConfig(updates: Partial<AppConfig>): Promise<void> {
    this.config = { ...this.config, ...updates };
    await this.saveConfig();
  }

  /**
   * Reset configuration to defaults
   */
  async resetConfig(): Promise<void> {
    this.config = { ...this.defaultConfig };
    await this.saveConfig();
  }

  /**
   * Get a specific configuration value
   */
  get<K extends keyof AppConfig>(key: K): AppConfig[K] {
    return this.config[key];
  }

  /**
   * Set a specific configuration value
   */
  async set<K extends keyof AppConfig>(key: K, value: AppConfig[K]): Promise<void> {
    this.config[key] = value;
    await this.saveConfig();
  }

  /**
   * Add a scan directory
   */
  async addScanDirectory(directory: string): Promise<void> {
    if (!this.config.scanDirectories.includes(directory)) {
      this.config.scanDirectories.push(directory);
      await this.saveConfig();
    }
  }

  /**
   * Remove a scan directory
   */
  async removeScanDirectory(directory: string): Promise<void> {
    this.config.scanDirectories = this.config.scanDirectories.filter(dir => dir !== directory);
    await this.saveConfig();
  }

  /**
   * Add an exclude pattern
   */
  async addExcludePattern(pattern: string): Promise<void> {
    if (!this.config.excludePatterns.includes(pattern)) {
      this.config.excludePatterns.push(pattern);
      await this.saveConfig();
    }
  }

  /**
   * Remove an exclude pattern
   */
  async removeExcludePattern(pattern: string): Promise<void> {
    this.config.excludePatterns = this.config.excludePatterns.filter(p => p !== pattern);
    await this.saveConfig();
  }

  /**
   * Update voice settings
   */
  async updateVoiceSettings(settings: Partial<VoiceSettings>): Promise<void> {
    this.config.voiceSettings = { ...this.config.voiceSettings, ...settings };
    await this.saveConfig();
  }

  /**
   * Validate configuration
   */
  validateConfig(config: Partial<AppConfig>): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Validate scan directories
    if (config.scanDirectories) {
      for (const dir of config.scanDirectories) {
        if (!path.isAbsolute(dir)) {
          errors.push(`Scan directory must be absolute path: ${dir}`);
        }
      }
    }

    // Validate exclude patterns
    if (config.excludePatterns) {
      for (const pattern of config.excludePatterns) {
        if (typeof pattern !== 'string' || pattern.trim().length === 0) {
          errors.push(`Invalid exclude pattern: ${pattern}`);
        }
      }
    }

    // Validate voice settings
    if (config.voiceSettings) {
      const { voiceSettings } = config;

      if (voiceSettings.provider && !Object.values(VoiceProvider).includes(voiceSettings.provider)) {
        errors.push(`Invalid voice provider: ${voiceSettings.provider}`);
      }

      if (voiceSettings.language && typeof voiceSettings.language !== 'string') {
        errors.push('Voice language must be a string');
      }

      if (voiceSettings.confidenceThreshold !== undefined) {
        if (typeof voiceSettings.confidenceThreshold !== 'number' || 
            voiceSettings.confidenceThreshold < 0 || 
            voiceSettings.confidenceThreshold > 1) {
          errors.push('Confidence threshold must be a number between 0 and 1');
        }
      }
    }

    // Validate analysis depth
    if (config.analysisDepth && !Object.values(AnalysisDepth).includes(config.analysisDepth)) {
      errors.push(`Invalid analysis depth: ${config.analysisDepth}`);
    }

    // Validate update interval
    if (config.updateInterval && !Object.values(UpdateInterval).includes(config.updateInterval)) {
      errors.push(`Invalid update interval: ${config.updateInterval}`);
    }

    // Validate max project size
    if (config.maxProjectSize && typeof config.maxProjectSize !== 'string') {
      errors.push('Max project size must be a string');
    }

    // Validate theme
    if (config.theme && !['light', 'dark', 'auto'].includes(config.theme)) {
      errors.push(`Invalid theme: ${config.theme}`);
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Export configuration to file
   */
  async exportConfig(filePath: string): Promise<void> {
    await fs.writeFile(filePath, JSON.stringify(this.config, null, 2), 'utf-8');
  }

  /**
   * Import configuration from file
   */
  async importConfig(filePath: string): Promise<void> {
    const importedConfig = await fs.readJson(filePath);
    const validation = this.validateConfig(importedConfig);
    
    if (!validation.isValid) {
      throw new Error(`Invalid configuration: ${validation.errors.join(', ')}`);
    }

    this.config = { ...this.defaultConfig, ...importedConfig };
    await this.saveConfig();
  }

  /**
   * Load configuration from file
   */
  private async loadConfig(): Promise<void> {
    if (await fs.pathExists(this.configPath)) {
      const loadedConfig = await fs.readJson(this.configPath);
      
      // Merge with defaults to ensure all required fields are present
      this.config = { ...this.defaultConfig, ...loadedConfig };
      
      // Validate loaded configuration
      const validation = this.validateConfig(this.config);
      if (!validation.isValid) {
        console.warn('Configuration validation failed:', validation.errors);
        // Use defaults for invalid fields
        this.config = { ...this.defaultConfig };
      }
    } else {
      // Use default configuration
      this.config = { ...this.defaultConfig };
    }
  }

  /**
   * Save configuration to file
   */
  private async saveConfig(): Promise<void> {
    try {
      // Ensure directory exists
      await fs.ensureDir(path.dirname(this.configPath));
      
      // Write configuration
      await fs.writeFile(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');
    } catch (error) {
      console.error('Failed to save configuration:', error);
      throw error;
    }
  }

  /**
   * Get default configuration
   */
  private getDefaultConfig(): AppConfig {
    return {
      scanDirectories: [],
      excludePatterns: [
        'node_modules',
        '.git',
        '.svn',
        '.hg',
        '.DS_Store',
        'Thumbs.db',
        '*.log',
        '*.tmp',
        '*.temp',
        '.vscode',
        '.idea',
        'dist',
        'build',
        'target',
        'bin',
        'obj',
        '.next',
        '.nuxt',
        'coverage',
        '.nyc_output',
        '.pytest_cache',
        '__pycache__',
        '*.pyc',
        '*.pyo',
        '*.pyd',
        '.cache'
      ],
      voiceSettings: {
        provider: VoiceProvider.LOCAL,
        language: 'en-US',
        pushToTalk: false,
        noiseReduction: true,
        continuousListening: false,
        confidenceThreshold: 0.7,
        autoExecuteCommands: false,
        voiceResponseEnabled: true
      },
      analysisDepth: AnalysisDepth.DETAILED,
      updateInterval: UpdateInterval.REALTIME,
      maxProjectSize: '1GB',
      databasePath: undefined,
      theme: 'auto',
      language: 'en'
    };
  }

  /**
   * Get configuration schema for validation
   */
  getConfigSchema(): any {
    return {
      type: 'object',
      properties: {
        scanDirectories: {
          type: 'array',
          items: { type: 'string' },
          description: 'Directories to scan for projects'
        },
        excludePatterns: {
          type: 'array',
          items: { type: 'string' },
          description: 'Patterns to exclude during scanning'
        },
        voiceSettings: {
          type: 'object',
          properties: {
            provider: {
              type: 'string',
              enum: Object.values(VoiceProvider),
              description: 'Voice processing provider'
            },
            language: {
              type: 'string',
              description: 'Voice recognition language (BCP 47 format)'
            },
            pushToTalk: {
              type: 'boolean',
              description: 'Enable push-to-talk mode'
            },
            noiseReduction: {
              type: 'boolean',
              description: 'Enable noise reduction'
            },
            continuousListening: {
              type: 'boolean',
              description: 'Enable continuous listening'
            },
            confidenceThreshold: {
              type: 'number',
              minimum: 0,
              maximum: 1,
              description: 'Minimum confidence threshold for voice commands'
            },
            autoExecuteCommands: {
              type: 'boolean',
              description: 'Automatically execute voice commands without confirmation'
            },
            voiceResponseEnabled: {
              type: 'boolean',
              description: 'Enable voice responses to commands'
            }
          },
          required: ['provider', 'language'],
          description: 'Voice processing settings'
        },
        analysisDepth: {
          type: 'string',
          enum: Object.values(AnalysisDepth),
          description: 'Depth of project analysis'
        },
        updateInterval: {
          type: 'string',
          enum: Object.values(UpdateInterval),
          description: 'How often to update project inventory'
        },
        maxProjectSize: {
          type: 'string',
          description: 'Maximum project size to analyze (e.g., "1GB", "500MB")'
        },
        databasePath: {
          type: 'string',
          description: 'Custom database file path'
        },
        theme: {
          type: 'string',
          enum: ['light', 'dark', 'auto'],
          description: 'Application theme'
        },
        language: {
          type: 'string',
          description: 'Application interface language'
        }
      },
      required: ['scanDirectories', 'excludePatterns', 'voiceSettings'],
      additionalProperties: false
    };
  }
}