import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs/promises';
import * as fsExtra from 'fs-extra';
import { LanguageDetector } from './LanguageDetector';
import { DependencyParser } from './DependencyParser';
import { DocumentationParser } from './DocumentationParser';
import { ConfigurationAnalyzer } from './ConfigurationAnalyzer';
import { ProjectFile, FileType } from '../../types';

/**
 * File Analysis Result Interface
 */
export interface FileAnalysis {
  path: string;
  type: string;
  size: number;
  language?: string;
  encoding: string;
  lineCount: number;
  complexity?: number;
  dependencies: string[];
  exports: string[];
  imports: string[];
  functions: FunctionInfo[];
  classes: ClassInfo[];
  comments: CommentInfo[];
  todos: TodoInfo[];
  issues: CodeIssue[];
  lastModified: Date;
  metadata: Record<string, any>;
}

/**
 * Project Analysis Result Interface
 */
export interface ProjectAnalysis {
  path: string;
  name: string;
  type: string;
  language: string;
  framework?: string;
  buildTool?: string;
  dependencies: DependencyInfo[];
  devDependencies: DependencyInfo[];
  structure: ProjectStructure;
  complexity: ComplexityMetrics;
  documentation: DocumentationInfo;
  configuration: ConfigurationInfo;
  issues: ProjectIssue[];
  insights: ProjectInsight[];
  lastAnalyzed: Date;
}

/**
 * Supporting Interfaces
 */
export interface FunctionInfo {
  name: string;
  line: number;
  parameters: string[];
  returnType?: string;
  complexity: number;
  documentation?: string;
}

export interface ClassInfo {
  name: string;
  line: number;
  methods: FunctionInfo[];
  properties: PropertyInfo[];
  extends?: string;
  implements?: string[];
  documentation?: string;
}

export interface PropertyInfo {
  name: string;
  type?: string;
  visibility: 'public' | 'private' | 'protected';
  isStatic: boolean;
}

export interface CommentInfo {
  type: 'single' | 'multi' | 'doc';
  content: string;
  line: number;
  tags?: string[];
}

export interface TodoInfo {
  content: string;
  line: number;
  priority: 'low' | 'medium' | 'high';
  type: 'TODO' | 'FIXME' | 'HACK' | 'NOTE';
}

export interface CodeIssue {
  type: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  line: number;
  column?: number;
  rule?: string;
}

export interface DependencyInfo {
  name: string;
  version: string;
  type: 'runtime' | 'development' | 'peer' | 'optional';
  source: string;
  license?: string;
  vulnerabilities?: SecurityVulnerability[];
}

export interface SecurityVulnerability {
  id: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  title: string;
  description: string;
  patchedVersions?: string;
}

export interface ProjectStructure {
  totalFiles: number;
  totalLines: number;
  fileTypes: Record<string, number>;
  directories: DirectoryInfo[];
  largestFiles: FileInfo[];
  duplicateFiles: DuplicateFileInfo[];
}

export interface DirectoryInfo {
  path: string;
  fileCount: number;
  totalSize: number;
  depth: number;
}

export interface FileInfo {
  path: string;
  size: number;
  lines: number;
  type: string;
}

export interface DuplicateFileInfo {
  files: string[];
  hash: string;
  size: number;
}

export interface ComplexityMetrics {
  overall: number;
  cyclomatic: number;
  cognitive: number;
  maintainabilityIndex: number;
  technicalDebt: TechnicalDebtInfo;
}

export interface TechnicalDebtInfo {
  hours: number;
  cost: number;
  issues: DebtIssue[];
}

export interface DebtIssue {
  type: string;
  severity: string;
  effort: number;
  description: string;
}

export interface DocumentationInfo {
  coverage: number;
  readmePresent: boolean;
  apiDocPresent: boolean;
  inlineDocCoverage: number;
  outdatedDocs: string[];
}

export interface ConfigurationInfo {
  buildConfig: string[];
  environmentConfig: string[];
  packageConfig: string[];
  securityConfig: SecurityConfigInfo;
}

export interface SecurityConfigInfo {
  hasSecurityPolicy: boolean;
  vulnerabilities: SecurityVulnerability[];
  recommendations: string[];
}

export interface ProjectIssue {
  type: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  message: string;
  file?: string;
  line?: number;
  rule?: string;
  category: string;
}

export interface ProjectInsight {
  type: string;
  category: 'performance' | 'security' | 'maintainability' | 'best-practices';
  message: string;
  confidence: number;
  actionable: boolean;
  recommendation?: string;
}

/**
 * Content Analyzer Class
 * Main analyzer that orchestrates all analysis components
 */
export class ContentAnalyzer extends EventEmitter {
  private languageDetector: LanguageDetector;
  private dependencyParser: DependencyParser;
  private documentationParser: DocumentationParser;
  private configurationAnalyzer: ConfigurationAnalyzer;

  constructor() {
    super();
    this.languageDetector = new LanguageDetector();
    this.dependencyParser = new DependencyParser();
    this.documentationParser = new DocumentationParser();
    this.configurationAnalyzer = new ConfigurationAnalyzer();
  }

  /**
   * Analyze a single file
   */
  async analyzeFile(filePath: string): Promise<FileAnalysis> {
    try {
      this.emit('analysis-start', { file: filePath });

      // Get file stats
      const stats = await fs.stat(filePath);
      const content = await fs.readFile(filePath, 'utf-8');
      
      // Basic analysis
      const analysis: FileAnalysis = {
        path: filePath,
        type: path.extname(filePath).toLowerCase(),
        size: stats.size,
        encoding: 'utf-8',
        lineCount: content.split('\n').length,
        dependencies: [],
        exports: [],
        imports: [],
        functions: [],
        classes: [],
        comments: [],
        todos: [],
        issues: [],
        lastModified: stats.mtime,
        metadata: {}
      };

      // Language detection - get primary language from file extension and content
      const languageStats = await this.languageDetector.detectLanguages([{
        id: 'temp',
        projectId: 'temp',
        relativePath: path.basename(filePath),
        fullPath: filePath,
        type: 'source_code' as any,
        size: content.length,
        lastModified: stats.mtime,
        contentHash: '',
        extractedContent: content,
        isDirectory: false,
        isExecutable: false
      }]);
      analysis.language = languageStats.length > 0 ? languageStats[0].language : 'unknown';

      // Extract code elements
      await this.extractCodeElements(content, analysis);

      // Extract comments and todos
      this.extractCommentsAndTodos(content, analysis);

      // Calculate complexity
      analysis.complexity = this.calculateComplexity(content, analysis.language);

      this.emit('analysis-complete', { file: filePath, analysis });
      return analysis;

    } catch (error) {
      this.emit('analysis-error', { file: filePath, error });
      throw new Error(`Failed to analyze file ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Analyze an entire project
   */
  async analyzeProject(projectPath: string): Promise<ProjectAnalysis> {
    try {
      this.emit('project-analysis-start', { path: projectPath });

      const analysis: ProjectAnalysis = {
        path: projectPath,
        name: path.basename(projectPath),
        type: 'unknown',
        language: 'unknown',
        dependencies: [],
        devDependencies: [],
        structure: {
          totalFiles: 0,
          totalLines: 0,
          fileTypes: {},
          directories: [],
          largestFiles: [],
          duplicateFiles: []
        },
        complexity: {
          overall: 0,
          cyclomatic: 0,
          cognitive: 0,
          maintainabilityIndex: 0,
          technicalDebt: {
            hours: 0,
            cost: 0,
            issues: []
          }
        },
        documentation: {
          coverage: 0,
          readmePresent: false,
          apiDocPresent: false,
          inlineDocCoverage: 0,
          outdatedDocs: []
        },
        configuration: {
          buildConfig: [],
          environmentConfig: [],
          packageConfig: [],
          securityConfig: {
            hasSecurityPolicy: false,
            vulnerabilities: [],
            recommendations: []
          }
        },
        issues: [],
        insights: [],
        lastAnalyzed: new Date()
      };

      // Detect project type and language
      await this.detectProjectTypeAndLanguage(projectPath, analysis);

      // Analyze dependencies
      const packageInfos = await this.dependencyParser.parseDependencies(projectPath, analysis.name || 'project');
      analysis.dependencies = packageInfos.map(pkg => ({
        name: pkg.name,
        version: pkg.version,
        type: this.mapDependencyType(pkg.type),
        source: pkg.source,
        license: pkg.license,
        vulnerabilities: []
      }));
      analysis.devDependencies = packageInfos.filter(pkg => pkg.isDev).map(pkg => ({
        name: pkg.name,
        version: pkg.version,
        type: this.mapDependencyType(pkg.type),
        source: pkg.source,
        license: pkg.license,
        vulnerabilities: []
      }));

      // Analyze project structure
      analysis.structure = await this.analyzeProjectStructure(projectPath);

      // Analyze documentation
      const projectFilesForDocs = await this.getProjectFiles(projectPath);
      const documentationArray = await this.documentationParser.parseDocumentation(projectFilesForDocs, projectPath);
      analysis.documentation = {
        coverage: documentationArray.length > 0 ? 0.5 : 0, // Simplified coverage calculation
        readmePresent: documentationArray.some(doc => doc.type === 'readme'),
        apiDocPresent: documentationArray.some(doc => doc.type === 'api_doc'),
        inlineDocCoverage: documentationArray.filter(doc => doc.type === 'docstring' || doc.type === 'comment').length / Math.max(1, documentationArray.length),
        outdatedDocs: [] // Simplified - would need more complex analysis
      };

      // Analyze configuration
      const projectFilesForConfig = await this.getProjectFiles(projectPath);
      const configurationArray = await this.configurationAnalyzer.analyzeConfigurations(projectFilesForConfig, projectPath);
      analysis.configuration = {
        buildConfig: configurationArray.filter(config => config.purpose.toString() === 'build').map(config => config.source),
        environmentConfig: configurationArray.filter(config => config.purpose.toString() === 'environment').map(config => config.source),
        packageConfig: configurationArray.filter(config => config.purpose.toString() === 'package').map(config => config.source),
        securityConfig: {
          hasSecurityPolicy: configurationArray.some(config => config.purpose.toString() === 'security' || config.security.hasSecrets),
          vulnerabilities: configurationArray.flatMap(config => config.security.vulnerabilities.map(vuln => ({ 
            id: vuln,
            severity: 'medium' as any,
            title: vuln,
            description: vuln
          }))),
          recommendations: configurationArray.flatMap(config => config.security.recommendations)
        }
      };

      // Calculate overall complexity
      analysis.complexity = await this.calculateProjectComplexity(projectPath);

      // Generate insights
      analysis.insights = await this.generateProjectInsights(analysis);

      this.emit('project-analysis-complete', { path: projectPath, analysis });
      return analysis;

    } catch (error) {
      this.emit('project-analysis-error', { path: projectPath, error });
      throw new Error(`Failed to analyze project ${projectPath}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Extract code elements (functions, classes, imports, exports)
   */
  private async extractCodeElements(content: string, analysis: FileAnalysis): Promise<void> {
    const language = analysis.language;

    if (language === 'javascript' || language === 'typescript') {
      this.extractJavaScriptElements(content, analysis);
    } else if (language === 'python') {
      this.extractPythonElements(content, analysis);
    } else if (language === 'java') {
      this.extractJavaElements(content, analysis);
    }
    // Add more language-specific extractors as needed
  }

  /**
   * Extract JavaScript/TypeScript elements
   */
  private extractJavaScriptElements(content: string, analysis: FileAnalysis): void {
    const lines = content.split('\n');

    lines.forEach((line, index) => {
      const lineNum = index + 1;
      
      // Extract imports
      const importMatch = line.match(/^import\s+.*?from\s+['"](.+?)['"]/);
      if (importMatch) {
        analysis.imports.push(importMatch[1]);
      }

      // Extract exports
      const exportMatch = line.match(/^export\s+(class|function|const|let|var)\s+(\w+)/);
      if (exportMatch) {
        analysis.exports.push(exportMatch[2]);
      }

      // Extract functions
      const functionMatch = line.match(/^\s*(export\s+)?(async\s+)?function\s+(\w+)\s*\(/);
      if (functionMatch) {
        analysis.functions.push({
          name: functionMatch[3],
          line: lineNum,
          parameters: [],
          complexity: 1,
          documentation: this.extractFunctionDoc(lines, index)
        });
      }

      // Extract classes
      const classMatch = line.match(/^\s*(export\s+)?class\s+(\w+)/);
      if (classMatch) {
        analysis.classes.push({
          name: classMatch[2],
          line: lineNum,
          methods: [],
          properties: [],
          documentation: this.extractClassDoc(lines, index)
        });
      }
    });
  }

  /**
   * Extract Python elements
   */
  private extractPythonElements(content: string, analysis: FileAnalysis): void {
    const lines = content.split('\n');

    lines.forEach((line, index) => {
      const lineNum = index + 1;
      
      // Extract imports
      const importMatch = line.match(/^(from\s+\S+\s+)?import\s+(.+)/);
      if (importMatch) {
        analysis.imports.push(importMatch[2]);
      }

      // Extract functions
      const functionMatch = line.match(/^\s*def\s+(\w+)\s*\(/);
      if (functionMatch) {
        analysis.functions.push({
          name: functionMatch[1],
          line: lineNum,
          parameters: [],
          complexity: 1,
          documentation: this.extractPythonDocstring(lines, index)
        });
      }

      // Extract classes
      const classMatch = line.match(/^\s*class\s+(\w+)/);
      if (classMatch) {
        analysis.classes.push({
          name: classMatch[1],
          line: lineNum,
          methods: [],
          properties: [],
          documentation: this.extractPythonDocstring(lines, index)
        });
      }
    });
  }

  /**
   * Extract Java elements
   */
  private extractJavaElements(content: string, analysis: FileAnalysis): void {
    const lines = content.split('\n');

    lines.forEach((line, index) => {
      const lineNum = index + 1;
      
      // Extract imports
      const importMatch = line.match(/^import\s+(.+?);/);
      if (importMatch) {
        analysis.imports.push(importMatch[1]);
      }

      // Extract classes
      const classMatch = line.match(/^\s*(public\s+)?(class|interface)\s+(\w+)/);
      if (classMatch) {
        analysis.classes.push({
          name: classMatch[3],
          line: lineNum,
          methods: [],
          properties: [],
          documentation: this.extractJavaDoc(lines, index)
        });
      }
    });
  }

  /**
   * Extract comments and todos
   */
  private extractCommentsAndTodos(content: string, analysis: FileAnalysis): void {
    const lines = content.split('\n');

    lines.forEach((line, index) => {
      const lineNum = index + 1;
      
      // Single line comments
      const singleCommentMatch = line.match(/\/\/\s*(.+)/);
      if (singleCommentMatch) {
        const content = singleCommentMatch[1];
        analysis.comments.push({
          type: 'single',
          content,
          line: lineNum
        });

        // Check for todos
        const todoMatch = content.match(/(TODO|FIXME|HACK|NOTE):\s*(.+)/i);
        if (todoMatch) {
          analysis.todos.push({
            content: todoMatch[2],
            line: lineNum,
            priority: this.determineTodoPriority(todoMatch[1]),
            type: todoMatch[1].toUpperCase() as 'TODO' | 'FIXME' | 'HACK' | 'NOTE'
          });
        }
      }

      // Python comments
      const pythonCommentMatch = line.match(/#\s*(.+)/);
      if (pythonCommentMatch) {
        const content = pythonCommentMatch[1];
        analysis.comments.push({
          type: 'single',
          content,
          line: lineNum
        });
      }
    });
  }

  /**
   * Calculate code complexity
   */
  private calculateComplexity(content: string, language?: string): number {
    let complexity = 1; // Base complexity

    // Count control flow statements
    const controlFlowPatterns = [
      /\bif\b/g,
      /\belse\b/g,
      /\bwhile\b/g,
      /\bfor\b/g,
      /\bswitch\b/g,
      /\bcatch\b/g,
      /\btry\b/g,
      /\?\s*:/g, // Ternary operator
    ];

    controlFlowPatterns.forEach(pattern => {
      const matches = content.match(pattern);
      if (matches) {
        complexity += matches.length;
      }
    });

    return complexity;
  }

  /**
   * Detect project type and primary language
   */
  private async detectProjectTypeAndLanguage(projectPath: string, analysis: ProjectAnalysis): Promise<void> {
    try {
      const files = await fs.readdir(projectPath);
      
      // Check for specific project indicators
      if (files.includes('package.json')) {
        analysis.type = 'nodejs';
        analysis.language = 'javascript';
      } else if (files.includes('requirements.txt') || files.includes('setup.py')) {
        analysis.type = 'python';
        analysis.language = 'python';
      } else if (files.includes('pom.xml') || files.includes('build.gradle')) {
        analysis.type = 'java';
        analysis.language = 'java';
      } else if (files.includes('Cargo.toml')) {
        analysis.type = 'rust';
        analysis.language = 'rust';
      } else if (files.includes('go.mod')) {
        analysis.type = 'go';
        analysis.language = 'go';
      }

    } catch (error) {
      console.warn(`Could not detect project type for ${projectPath}:`, error);
    }
  }

  /**
   * Analyze project structure
   */
  private async analyzeProjectStructure(projectPath: string): Promise<ProjectStructure> {
    const structure: ProjectStructure = {
      totalFiles: 0,
      totalLines: 0,
      fileTypes: {},
      directories: [],
      largestFiles: [],
      duplicateFiles: []
    };

    try {
      await this.walkDirectory(projectPath, structure);
    } catch (error) {
      console.warn(`Could not analyze structure for ${projectPath}:`, error);
    }

    return structure;
  }

  /**
   * Walk directory recursively to analyze structure
   */
  private async walkDirectory(dirPath: string, structure: ProjectStructure, depth = 0): Promise<void> {
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        if (entry.isDirectory()) {
          structure.directories.push({
            path: fullPath,
            fileCount: 0,
            totalSize: 0,
            depth
          });
          await this.walkDirectory(fullPath, structure, depth + 1);
        } else if (entry.isFile()) {
          const stats = await fs.stat(fullPath);
          const ext = path.extname(entry.name).toLowerCase();
          
          structure.totalFiles++;
          structure.fileTypes[ext] = (structure.fileTypes[ext] || 0) + 1;

          // Count lines for text files
          if (this.isTextFile(ext)) {
            try {
              const content = await fs.readFile(fullPath, 'utf-8');
              const lines = content.split('\n').length;
              structure.totalLines += lines;

              structure.largestFiles.push({
                path: fullPath,
                size: stats.size,
                lines,
                type: ext
              });
            } catch {
              // Skip files that can't be read as text
            }
          }
        }
      }
    } catch (error) {
      console.warn(`Could not read directory ${dirPath}:`, error);
    }
  }

  /**
   * Calculate project-wide complexity metrics
   */
  private async calculateProjectComplexity(projectPath: string): Promise<ComplexityMetrics> {
    return {
      overall: 0,
      cyclomatic: 0,
      cognitive: 0,
      maintainabilityIndex: 80,
      technicalDebt: {
        hours: 0,
        cost: 0,
        issues: []
      }
    };
  }

  /**
   * Generate project insights
   */
  private async generateProjectInsights(analysis: ProjectAnalysis): Promise<ProjectInsight[]> {
    const insights: ProjectInsight[] = [];

    // Add insights based on analysis results
    if (analysis.documentation.coverage < 0.5) {
      insights.push({
        type: 'low-documentation',
        category: 'maintainability',
        message: 'Project has low documentation coverage',
        confidence: 0.9,
        actionable: true,
        recommendation: 'Consider adding more documentation to improve maintainability'
      });
    }

    return insights;
  }

  /**
   * Helper methods
   */
  private extractFunctionDoc(lines: string[], functionLineIndex: number): string | undefined {
    // Look for JSDoc comments above the function
    for (let i = functionLineIndex - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (line.startsWith('/**')) {
        return this.extractJSDoc(lines, i);
      }
      if (line && !line.startsWith('//') && !line.startsWith('*')) {
        break;
      }
    }
    return undefined;
  }

  private extractClassDoc(lines: string[], classLineIndex: number): string | undefined {
    return this.extractFunctionDoc(lines, classLineIndex);
  }

  private extractJavaDoc(lines: string[], classLineIndex: number): string | undefined {
    return this.extractFunctionDoc(lines, classLineIndex);
  }

  private extractPythonDocstring(lines: string[], defLineIndex: number): string | undefined {
    // Look for docstring after the function/class definition
    if (defLineIndex + 1 < lines.length) {
      const nextLine = lines[defLineIndex + 1].trim();
      if (nextLine.startsWith('"""') || nextLine.startsWith("'''")) {
        return nextLine;
      }
    }
    return undefined;
  }

  private extractJSDoc(lines: string[], startIndex: number): string {
    let doc = '';
    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];
      doc += line + '\n';
      if (line.includes('*/')) {
        break;
      }
    }
    return doc;
  }

  private determineTodoPriority(type: string): 'low' | 'medium' | 'high' {
    switch (type.toUpperCase()) {
      case 'FIXME':
        return 'high';
      case 'TODO':
        return 'medium';
      case 'HACK':
        return 'high';
      case 'NOTE':
        return 'low';
      default:
        return 'medium';
    }
  }

  private isTextFile(extension: string): boolean {
    const textExtensions = [
      '.txt', '.md', '.js', '.ts', '.tsx', '.jsx', '.py', '.java', '.cpp', '.c', '.h',
      '.css', '.scss', '.sass', '.less', '.html', '.htm', '.xml', '.json', '.yml', '.yaml',
      '.toml', '.ini', '.cfg', '.conf', '.sh', '.bat', '.ps1', '.sql', '.php', '.rb', '.go',
      '.rs', '.swift', '.kt', '.scala', '.clj', '.hs', '.elm', '.dart', '.vue', '.svelte'
    ];
    return textExtensions.includes(extension);
  }

  /**
   * Get project files for analysis
   */
  private async getProjectFiles(projectPath: string): Promise<ProjectFile[]> {
    const files: ProjectFile[] = [];
    
    try {
      const entries = await fsExtra.readdir(projectPath, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(projectPath, entry.name);
        const stats = await fsExtra.stat(fullPath);
        
        const file: ProjectFile = {
          id: fullPath,
          projectId: 'temp',
          relativePath: entry.name,
          fullPath,
          type: entry.isDirectory() ? 'directory' as any : this.getFileType(entry.name),
          size: stats.size,
          lastModified: stats.mtime,
          contentHash: '',
          isDirectory: entry.isDirectory(),
          isExecutable: false
        };
        
        if (!entry.isDirectory() && stats.size < 1024 * 1024) { // Only read files < 1MB
          try {
            file.extractedContent = await fsExtra.readFile(fullPath, 'utf-8');
          } catch {
            // Skip binary files or files that can't be read as text
          }
        }
        
        files.push(file);
      }
    } catch (error) {
      console.warn(`Failed to read directory ${projectPath}:`, error);
    }
    
    return files;
  }

  /**
   * Determine file type from extension
   */
  private getFileType(filename: string): FileType {
    const ext = path.extname(filename).toLowerCase();
    
    if (['.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.cs', '.cpp', '.c', '.go', '.rs'].includes(ext)) {
      return FileType.SOURCE_CODE;
    }
    if (['.json', '.yml', '.yaml', '.xml', '.ini', '.conf', '.config'].includes(ext)) {
      return FileType.CONFIGURATION;
    }
    if (['.md', '.txt', '.rst', '.adoc'].includes(ext)) {
      return FileType.DOCUMENTATION;
    }
    if (['.test.js', '.spec.js', '.test.ts', '.spec.ts'].some(testExt => filename.includes(testExt))) {
      return FileType.TEST;
    }
    
    return FileType.OTHER;
  }

  /**
   * Map DependencyType enum to string type expected by DependencyInfo
   */
  private mapDependencyType(type: any): 'runtime' | 'development' | 'peer' | 'optional' {
    switch (type) {
      case 'PRODUCTION':
      case 'production':
        return 'runtime';
      case 'DEVELOPMENT':
      case 'development':
        return 'development';
      case 'PEER':
      case 'peer':
        return 'peer';
      case 'OPTIONAL':
      case 'optional':
        return 'optional';
      default:
        return 'runtime';
    }
  }
}