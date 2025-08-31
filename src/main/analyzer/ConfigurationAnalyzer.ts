import * as fs from 'fs-extra';
import * as path from 'path';
import { ProjectFile, FileType } from '../../types';

export interface ConfigurationInfo {
  type: 'json' | 'yaml' | 'xml' | 'ini' | 'toml' | 'properties' | 'env';
  purpose: ConfigPurpose;
  structure: ConfigStructure;
  security: SecurityAnalysis;
  environment: EnvironmentConfig[];
  dependencies: string[];
  services: ServiceConfig[];
  source: string;
  isValid: boolean;
  errors: string[];
}

export interface ConfigStructure {
  keys: ConfigKey[];
  sections: ConfigSection[];
  depth: number;
  complexity: number;
}

export interface ConfigKey {
  path: string;
  value: any;
  type: string;
  description?: string;
  isSecret: boolean;
  isRequired: boolean;
  defaultValue?: any;
}

export interface ConfigSection {
  name: string;
  keys: string[];
  subsections: string[];
  purpose: string;
}

export interface SecurityAnalysis {
  hasSecrets: boolean;
  secrets: SecretInfo[];
  vulnerabilities: string[];
  recommendations: string[];
}

export interface SecretInfo {
  key: string;
  type: 'api_key' | 'password' | 'token' | 'certificate' | 'private_key' | 'connection_string';
  severity: 'low' | 'medium' | 'high' | 'critical';
  exposed: boolean;
  recommendation: string;
}

export interface EnvironmentConfig {
  name: string;
  variables: EnvVariable[];
  purpose: string;
}

export interface EnvVariable {
  name: string;
  value?: string;
  required: boolean;
  description?: string;
  example?: string;
}

export interface ServiceConfig {
  name: string;
  type: 'database' | 'api' | 'cache' | 'message_queue' | 'file_storage' | 'monitoring' | 'other';
  connection: ConnectionInfo;
  settings: Record<string, any>;
}

export interface ConnectionInfo {
  host?: string;
  port?: number;
  protocol?: string;
  authentication?: AuthInfo;
}

export interface AuthInfo {
  type: 'basic' | 'token' | 'oauth' | 'certificate' | 'none';
  credentials?: Record<string, any>;
}

export enum ConfigPurpose {
  BUILD = 'build',
  RUNTIME = 'runtime',
  DEVELOPMENT = 'development',
  TESTING = 'testing',
  DEPLOYMENT = 'deployment',
  MONITORING = 'monitoring',
  SECURITY = 'security',
  DATABASE = 'database',
  API = 'api',
  ENVIRONMENT = 'environment',
  PACKAGE = 'package',
  TOOL = 'tool',
  UNKNOWN = 'unknown'
}

export class ConfigurationAnalyzer {
  private static readonly CONFIG_PATTERNS = {
    // Build configurations
    build: {
      files: ['webpack.config.js', 'rollup.config.js', 'vite.config.js', 'build.gradle', 'pom.xml', 'Makefile', 'CMakeLists.txt'],
      purpose: ConfigPurpose.BUILD
    },
    
    // Package managers
    package: {
      files: ['package.json', 'composer.json', 'Cargo.toml', 'go.mod', 'requirements.txt', 'Pipfile'],
      purpose: ConfigPurpose.PACKAGE
    },
    
    // Environment configurations
    environment: {
      files: ['.env', '.env.local', '.env.development', '.env.production', '.env.example'],
      purpose: ConfigPurpose.ENVIRONMENT
    },
    
    // Runtime configurations
    runtime: {
      files: ['config.json', 'app.config', 'appsettings.json', 'application.yml', 'server.conf'],
      purpose: ConfigPurpose.RUNTIME
    },
    
    // Database configurations
    database: {
      files: ['database.yml', 'db.config', 'hibernate.cfg.xml', 'sequelize.config.js'],
      purpose: ConfigPurpose.DATABASE
    },
    
    // Development tools
    development: {
      files: ['.gitignore', '.gitattributes', '.editorconfig', '.prettierrc', '.eslintrc', 'tsconfig.json'],
      purpose: ConfigPurpose.DEVELOPMENT
    },
    
    // Testing configurations
    testing: {
      files: ['jest.config.js', 'karma.conf.js', 'protractor.conf.js', 'cypress.json', 'phpunit.xml'],
      purpose: ConfigPurpose.TESTING
    },
    
    // Deployment configurations
    deployment: {
      files: ['Dockerfile', 'docker-compose.yml', 'kubernetes.yaml', '.gitlab-ci.yml', '.github/workflows', 'azure-pipelines.yml'],
      purpose: ConfigPurpose.DEPLOYMENT
    },
    
    // Monitoring configurations
    monitoring: {
      files: ['prometheus.yml', 'grafana.json', 'newrelic.yml', 'datadog.yaml'],
      purpose: ConfigPurpose.MONITORING
    }
  };

  private static readonly SECRET_PATTERNS = [
    { pattern: /api[_-]?key/i, type: 'api_key' as const, severity: 'high' as const },
    { pattern: /secret[_-]?key/i, type: 'api_key' as const, severity: 'high' as const },
    { pattern: /password/i, type: 'password' as const, severity: 'critical' as const },
    { pattern: /passwd/i, type: 'password' as const, severity: 'critical' as const },
    { pattern: /token/i, type: 'token' as const, severity: 'high' as const },
    { pattern: /jwt[_-]?secret/i, type: 'token' as const, severity: 'critical' as const },
    { pattern: /private[_-]?key/i, type: 'private_key' as const, severity: 'critical' as const },
    { pattern: /certificate/i, type: 'certificate' as const, severity: 'medium' as const },
    { pattern: /connection[_-]?string/i, type: 'connection_string' as const, severity: 'high' as const },
    { pattern: /database[_-]?url/i, type: 'connection_string' as const, severity: 'high' as const }
  ];

  /**
   * Analyze configuration files in the project
   */
  async analyzeConfigurations(files: ProjectFile[], projectPath: string): Promise<ConfigurationInfo[]> {
    const configurations: ConfigurationInfo[] = [];
    
    const configFiles = files.filter(f => this.isConfigurationFile(f));
    
    for (const file of configFiles) {
      try {
        const configInfo = await this.analyzeConfigurationFile(file, projectPath);
        if (configInfo) {
          configurations.push(configInfo);
        }
      } catch (error) {
        console.error(`Error analyzing config file ${file.relativePath}:`, error);
      }
    }

    return configurations;
  }

  /**
   * Check if file is a configuration file
   */
  private isConfigurationFile(file: ProjectFile): boolean {
    if (file.isDirectory || file.type !== FileType.CONFIGURATION) {
      return false;
    }

    const fileName = path.basename(file.relativePath).toLowerCase();
    const ext = path.extname(file.relativePath).toLowerCase();
    
    // Check against known config file patterns
    for (const category of Object.values(ConfigurationAnalyzer.CONFIG_PATTERNS)) {
      if (category.files.some(pattern => 
        fileName.includes(pattern) || file.relativePath.includes(pattern)
      )) {
        return true;
      }
    }

    // Check common config file extensions
    const configExtensions = ['.json', '.yaml', '.yml', '.xml', '.ini', '.toml', '.conf', '.config', '.properties'];
    return configExtensions.includes(ext);
  }

  /**
   * Analyze a single configuration file
   */
  private async analyzeConfigurationFile(file: ProjectFile, projectPath: string): Promise<ConfigurationInfo | null> {
    if (!file.extractedContent) {
      try {
        file.extractedContent = await fs.readFile(file.fullPath, 'utf-8');
      } catch (error) {
        return null;
      }
    }

    const ext = path.extname(file.relativePath).toLowerCase();
    const fileName = path.basename(file.relativePath).toLowerCase();
    
    // Determine config type and purpose
    const type = this.detectConfigurationType(ext, fileName);
    const purpose = this.detectConfigurationPurpose(file.relativePath, fileName);
    
    // Parse configuration content
    let parsedContent: any = null;
    let isValid = true;
    const errors: string[] = [];

    try {
      parsedContent = this.parseConfigurationContent(file.extractedContent, type);
    } catch (error) {
      isValid = false;
      errors.push(`Parse error: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Analyze structure
    const structure = this.analyzeConfigurationStructure(parsedContent, type);
    
    // Analyze security
    const security = this.analyzeConfigurationSecurity(file.extractedContent, parsedContent, file.relativePath);
    
    // Extract environment configurations
    const environment = this.extractEnvironmentConfigs(parsedContent, type, fileName);
    
    // Extract service configurations
    const services = this.extractServiceConfigs(parsedContent, type);
    
    // Extract dependencies
    const dependencies = this.extractConfigDependencies(parsedContent, type, fileName);

    return {
      type,
      purpose,
      structure,
      security,
      environment,
      dependencies,
      services,
      source: file.relativePath,
      isValid,
      errors
    };
  }

  /**
   * Detect configuration file type
   */
  private detectConfigurationType(ext: string, fileName: string): ConfigurationInfo['type'] {
    if (ext === '.json' || fileName.endsWith('.json')) return 'json';
    if (ext === '.yaml' || ext === '.yml') return 'yaml';
    if (ext === '.xml') return 'xml';
    if (ext === '.ini' || ext === '.cfg') return 'ini';
    if (ext === '.toml') return 'toml';
    if (ext === '.properties') return 'properties';
    if (fileName.startsWith('.env')) return 'env';
    
    return 'json'; // Default fallback
  }

  /**
   * Detect configuration purpose
   */
  private detectConfigurationPurpose(filePath: string, fileName: string): ConfigPurpose {
    for (const [category, config] of Object.entries(ConfigurationAnalyzer.CONFIG_PATTERNS)) {
      if (config.files.some(pattern => fileName.includes(pattern) || filePath.includes(pattern))) {
        return config.purpose;
      }
    }
    
    return ConfigPurpose.UNKNOWN;
  }

  /**
   * Parse configuration content based on type
   */
  private parseConfigurationContent(content: string, type: ConfigurationInfo['type']): any {
    switch (type) {
      case 'json':
        return JSON.parse(content);
        
      case 'yaml':
        // Basic YAML parsing (simplified)
        return this.parseYaml(content);
        
      case 'xml':
        // Basic XML parsing (simplified)
        return this.parseXml(content);
        
      case 'ini':
        return this.parseIni(content);
        
      case 'toml':
        return this.parseToml(content);
        
      case 'properties':
        return this.parseProperties(content);
        
      case 'env':
        return this.parseEnv(content);
        
      default:
        return {};
    }
  }

  /**
   * Analyze configuration structure
   */
  private analyzeConfigurationStructure(content: any, type: ConfigurationInfo['type']): ConfigStructure {
    const keys: ConfigKey[] = [];
    const sections: ConfigSection[] = [];
    
    if (content && typeof content === 'object') {
      this.extractConfigKeys(content, '', keys);
      this.extractConfigSections(content, sections);
    }

    const depth = this.calculateConfigDepth(content);
    const complexity = this.calculateConfigComplexity(keys, sections);

    return { keys, sections, depth, complexity };
  }

  /**
   * Analyze security aspects of configuration
   */
  private analyzeConfigurationSecurity(rawContent: string, parsedContent: any, filePath: string): SecurityAnalysis {
    const secrets: SecretInfo[] = [];
    const vulnerabilities: string[] = [];
    const recommendations: string[] = [];

    // Detect secrets in content
    this.detectSecrets(rawContent, parsedContent, secrets);

    // Check for vulnerabilities
    if (secrets.length > 0) {
      vulnerabilities.push('Contains sensitive information');
      recommendations.push('Move secrets to environment variables or secure vault');
    }

    if (filePath.includes('.env') && !filePath.includes('.example')) {
      vulnerabilities.push('Environment file may be committed to version control');
      recommendations.push('Add .env files to .gitignore');
    }

    // Check for insecure configurations
    if (parsedContent && typeof parsedContent === 'object') {
      this.checkInsecureConfigurations(parsedContent, vulnerabilities, recommendations);
    }

    return {
      hasSecrets: secrets.length > 0,
      secrets,
      vulnerabilities,
      recommendations
    };
  }

  /**
   * Extract environment configurations
   */
  private extractEnvironmentConfigs(content: any, type: ConfigurationInfo['type'], fileName: string): EnvironmentConfig[] {
    const envConfigs: EnvironmentConfig[] = [];

    if (type === 'env') {
      const variables: EnvVariable[] = [];
      
      if (content && typeof content === 'object') {
        for (const [key, value] of Object.entries(content)) {
          variables.push({
            name: key,
            value: value as string,
            required: !fileName.includes('example'),
            description: this.inferEnvVarDescription(key)
          });
        }
      }

      envConfigs.push({
        name: fileName.includes('development') ? 'development' : 
              fileName.includes('production') ? 'production' : 
              fileName.includes('test') ? 'testing' : 'default',
        variables,
        purpose: 'Environment variable configuration'
      });
    }

    return envConfigs;
  }

  /**
   * Extract service configurations
   */
  private extractServiceConfigs(content: any, type: ConfigurationInfo['type']): ServiceConfig[] {
    const services: ServiceConfig[] = [];

    if (content && typeof content === 'object') {
      // Look for database configurations
      this.extractDatabaseConfigs(content, services);
      
      // Look for API configurations
      this.extractApiConfigs(content, services);
      
      // Look for cache configurations
      this.extractCacheConfigs(content, services);
    }

    return services;
  }

  /**
   * Extract configuration dependencies
   */
  private extractConfigDependencies(content: any, type: ConfigurationInfo['type'], fileName: string): string[] {
    const dependencies: string[] = [];

    if (type === 'json' && fileName === 'package.json' && content) {
      if (content.dependencies) {
        dependencies.push(...Object.keys(content.dependencies));
      }
      if (content.devDependencies) {
        dependencies.push(...Object.keys(content.devDependencies));
      }
    }

    return dependencies;
  }

  // Helper methods for parsing different formats

  private parseYaml(content: string): any {
    // Simplified YAML parser
    const result: any = {};
    const lines = content.split('\n');
    let currentPath: string[] = [];
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const match = line.match(/^(\s*)([^:]+):\s*(.*)$/);
      if (match) {
        const [, indent, key, value] = match;
        const level = Math.floor(indent.length / 2);
        
        currentPath = currentPath.slice(0, level);
        currentPath.push(key.trim());
        
        if (value.trim()) {
          this.setNestedValue(result, currentPath, value.trim());
        }
      }
    }
    
    return result;
  }

  private parseXml(content: string): any {
    // Very basic XML parsing
    const result: any = {};
    const tagMatches = content.match(/<(\w+)>(.*?)<\/\1>/g);
    
    if (tagMatches) {
      for (const match of tagMatches) {
        const tagMatch = match.match(/<(\w+)>(.*?)<\/\1>/);
        if (tagMatch) {
          result[tagMatch[1]] = tagMatch[2];
        }
      }
    }
    
    return result;
  }

  private parseIni(content: string): any {
    const result: any = {};
    let currentSection = '';
    
    const lines = content.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('#')) continue;
      
      const sectionMatch = trimmed.match(/^\[(.+)\]$/);
      if (sectionMatch) {
        currentSection = sectionMatch[1];
        result[currentSection] = {};
        continue;
      }
      
      const keyValueMatch = trimmed.match(/^([^=]+)=(.*)$/);
      if (keyValueMatch) {
        const key = keyValueMatch[1].trim();
        const value = keyValueMatch[2].trim();
        
        if (currentSection) {
          result[currentSection][key] = value;
        } else {
          result[key] = value;
        }
      }
    }
    
    return result;
  }

  private parseToml(content: string): any {
    // Very basic TOML parsing
    return this.parseIni(content); // Similar structure for basic cases
  }

  private parseProperties(content: string): any {
    const result: any = {};
    const lines = content.split('\n');
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const keyValueMatch = trimmed.match(/^([^=]+)=(.*)$/);
      if (keyValueMatch) {
        result[keyValueMatch[1].trim()] = keyValueMatch[2].trim();
      }
    }
    
    return result;
  }

  private parseEnv(content: string): any {
    const result: any = {};
    const lines = content.split('\n');
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      
      const keyValueMatch = trimmed.match(/^([^=]+)=(.*)$/);
      if (keyValueMatch) {
        result[keyValueMatch[1].trim()] = keyValueMatch[2].trim().replace(/^["']|["']$/g, '');
      }
    }
    
    return result;
  }

  // Helper methods for analysis

  private extractConfigKeys(obj: any, prefix: string, keys: ConfigKey[]): void {
    if (obj && typeof obj === 'object') {
      for (const [key, value] of Object.entries(obj)) {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          this.extractConfigKeys(value, fullPath, keys);
        } else {
          keys.push({
            path: fullPath,
            value,
            type: Array.isArray(value) ? 'array' : typeof value,
            isSecret: this.isSecretKey(key),
            isRequired: this.isRequiredKey(key)
          });
        }
      }
    }
  }

  private extractConfigSections(obj: any, sections: ConfigSection[]): void {
    if (obj && typeof obj === 'object') {
      for (const [key, value] of Object.entries(obj)) {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          const objectValue = value as Record<string, any>;
          sections.push({
            name: key,
            keys: Object.keys(objectValue),
            subsections: Object.keys(objectValue).filter(k => 
              objectValue[k] && typeof objectValue[k] === 'object' && !Array.isArray(objectValue[k])
            ),
            purpose: this.inferSectionPurpose(key)
          });
        }
      }
    }
  }

  private detectSecrets(rawContent: string, parsedContent: any, secrets: SecretInfo[]): void {
    // Check raw content for secret patterns
    for (const { pattern, type, severity } of ConfigurationAnalyzer.SECRET_PATTERNS) {
      const matches = rawContent.match(new RegExp(pattern.source + '.*', 'gi'));
      if (matches) {
        for (const match of matches) {
          const keyMatch = match.match(/([^=:]+)[=:]\s*(.+)/);
          if (keyMatch) {
            secrets.push({
              key: keyMatch[1].trim(),
              type,
              severity,
              exposed: !keyMatch[2].includes('${') && !keyMatch[2].includes('${ENV}'),
              recommendation: `Move ${keyMatch[1].trim()} to environment variables`
            });
          }
        }
      }
    }
  }

  private checkInsecureConfigurations(content: any, vulnerabilities: string[], recommendations: string[]): void {
    // Check for common insecure configurations
    if (content.ssl === false || content.https === false) {
      vulnerabilities.push('SSL/HTTPS disabled');
      recommendations.push('Enable SSL/HTTPS for secure communication');
    }

    if (content.debug === true || content.DEBUG === true) {
      vulnerabilities.push('Debug mode enabled');
      recommendations.push('Disable debug mode in production');
    }

    if (content.cors && content.cors.origin === '*') {
      vulnerabilities.push('Permissive CORS configuration');
      recommendations.push('Restrict CORS origin to specific domains');
    }
  }

  private calculateConfigDepth(obj: any, currentDepth: number = 0): number {
    if (!obj || typeof obj !== 'object') return currentDepth;
    
    let maxDepth = currentDepth;
    for (const value of Object.values(obj)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        maxDepth = Math.max(maxDepth, this.calculateConfigDepth(value, currentDepth + 1));
      }
    }
    
    return maxDepth;
  }

  private calculateConfigComplexity(keys: ConfigKey[], sections: ConfigSection[]): number {
    return keys.length + sections.length * 2;
  }

  private isSecretKey(key: string): boolean {
    return ConfigurationAnalyzer.SECRET_PATTERNS.some(({ pattern }) => pattern.test(key));
  }

  private isRequiredKey(key: string): boolean {
    const requiredPatterns = ['host', 'port', 'url', 'name', 'user', 'database'];
    return requiredPatterns.some(pattern => key.toLowerCase().includes(pattern));
  }

  private inferSectionPurpose(sectionName: string): string {
    const purposeMap: Record<string, string> = {
      database: 'Database configuration',
      server: 'Server configuration',
      api: 'API configuration',
      cache: 'Cache configuration',
      logging: 'Logging configuration',
      security: 'Security configuration',
      auth: 'Authentication configuration'
    };

    for (const [key, purpose] of Object.entries(purposeMap)) {
      if (sectionName.toLowerCase().includes(key)) {
        return purpose;
      }
    }

    return 'General configuration';
  }

  private inferEnvVarDescription(varName: string): string {
    const patterns = [
      { pattern: /port/i, description: 'Port number for service' },
      { pattern: /host/i, description: 'Host address' },
      { pattern: /url/i, description: 'Service URL' },
      { pattern: /key/i, description: 'API or encryption key' },
      { pattern: /secret/i, description: 'Secret value' },
      { pattern: /password/i, description: 'Password credential' },
      { pattern: /user/i, description: 'Username credential' },
      { pattern: /db/i, description: 'Database configuration' },
      { pattern: /debug/i, description: 'Debug mode flag' }
    ];

    for (const { pattern, description } of patterns) {
      if (pattern.test(varName)) {
        return description;
      }
    }

    return 'Configuration variable';
  }

  private extractDatabaseConfigs(content: any, services: ServiceConfig[]): void {
    const dbKeys = ['database', 'db', 'mongo', 'postgres', 'mysql', 'redis'];
    
    for (const key of dbKeys) {
      if (content[key]) {
        const config = content[key];
        services.push({
          name: key,
          type: 'database',
          connection: {
            host: config.host,
            port: config.port,
            protocol: config.protocol || this.inferDbProtocol(key)
          },
          settings: config
        });
      }
    }
  }

  private extractApiConfigs(content: any, services: ServiceConfig[]): void {
    const apiKeys = ['api', 'rest', 'graphql', 'webhook'];
    
    for (const key of apiKeys) {
      if (content[key]) {
        const config = content[key];
        services.push({
          name: key,
          type: 'api',
          connection: {
            host: config.host || config.baseUrl,
            port: config.port,
            protocol: config.protocol || 'https'
          },
          settings: config
        });
      }
    }
  }

  private extractCacheConfigs(content: any, services: ServiceConfig[]): void {
    const cacheKeys = ['cache', 'redis', 'memcached'];
    
    for (const key of cacheKeys) {
      if (content[key]) {
        const config = content[key];
        services.push({
          name: key,
          type: 'cache',
          connection: {
            host: config.host,
            port: config.port
          },
          settings: config
        });
      }
    }
  }

  private inferDbProtocol(dbType: string): string {
    const protocolMap: Record<string, string> = {
      postgres: 'postgresql',
      mysql: 'mysql',
      mongo: 'mongodb',
      redis: 'redis'
    };

    return protocolMap[dbType] || 'tcp';
  }

  private setNestedValue(obj: any, path: string[], value: any): void {
    let current = obj;
    for (let i = 0; i < path.length - 1; i++) {
      if (!current[path[i]]) {
        current[path[i]] = {};
      }
      current = current[path[i]];
    }
    current[path[path.length - 1]] = value;
  }
}