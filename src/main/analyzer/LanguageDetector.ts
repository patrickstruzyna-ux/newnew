import * as fs from 'fs-extra';
import * as path from 'path';
import { FileType, TechnologyInfo, ProjectFile } from '../../types';

export interface LanguageStats {
  language: string;
  fileCount: number;
  lineCount: number;
  size: number;
  confidence: number;
  extensions: string[];
  usage: 'primary' | 'secondary' | 'minimal';
}

export interface SyntaxAnalysis {
  complexity: number;
  functions: string[];
  classes: string[];
  imports: string[];
  exports: string[];
  dependencies: string[];
  documentation: string[];
  testFiles: boolean;
  buildFiles: boolean;
}

export class LanguageDetector {
  private static readonly LANGUAGE_PATTERNS = {
    javascript: {
      extensions: ['.js', '.jsx', '.mjs'],
      keywords: ['function', 'var', 'let', 'const', 'class', 'import', 'export', 'require'],
      patterns: [
        /function\s+\w+\s*\(/,
        /const\s+\w+\s*=/,
        /let\s+\w+\s*=/,
        /var\s+\w+\s*=/,
        /class\s+\w+/,
        /import\s+.*from/,
        /module\.exports\s*=/,
        /require\s*\(/
      ],
      weight: 1.0
    },
    typescript: {
      extensions: ['.ts', '.tsx'],
      keywords: ['interface', 'type', 'enum', 'namespace', 'declare', 'implements', 'extends'],
      patterns: [
        /interface\s+\w+/,
        /type\s+\w+\s*=/,
        /enum\s+\w+/,
        /:\s*\w+(\[\])?(\s*\||\s*&|\s*=)/,
        /function\s+\w+\s*\([^)]*:\s*\w+/,
        /class\s+\w+\s*implements/,
        /namespace\s+\w+/
      ],
      weight: 1.2
    },
    python: {
      extensions: ['.py', '.pyx', '.pyw'],
      keywords: ['def', 'class', 'import', 'from', 'if __name__', 'self', 'lambda'],
      patterns: [
        /def\s+\w+\s*\(/,
        /class\s+\w+(\([^)]*\))?:/,
        /import\s+\w+/,
        /from\s+\w+\s+import/,
        /if\s+__name__\s*==\s*['"]\w+['"]:/,
        /self\.\w+/,
        /lambda\s+.*:/
      ],
      weight: 1.0
    },
    java: {
      extensions: ['.java'],
      keywords: ['public', 'private', 'protected', 'class', 'interface', 'package', 'import'],
      patterns: [
        /public\s+class\s+\w+/,
        /private\s+\w+\s+\w+/,
        /public\s+static\s+void\s+main/,
        /package\s+[\w.]+;/,
        /import\s+[\w.]+;/,
        /interface\s+\w+/,
        /@\w+(\([^)]*\))?/
      ],
      weight: 1.0
    },
    csharp: {
      extensions: ['.cs'],
      keywords: ['using', 'namespace', 'class', 'interface', 'public', 'private', 'static'],
      patterns: [
        /using\s+[\w.]+;/,
        /namespace\s+[\w.]+/,
        /public\s+class\s+\w+/,
        /private\s+\w+\s+\w+/,
        /public\s+static\s+void\s+Main/,
        /\[assembly:\s*\w+/,
        /#region\s+.*|#endregion/
      ],
      weight: 1.0
    },
    cpp: {
      extensions: ['.cpp', '.cxx', '.cc', '.c++', '.hpp', '.hxx', '.hh', '.h++'],
      keywords: ['#include', 'namespace', 'class', 'struct', 'template', 'virtual', 'override'],
      patterns: [
        /#include\s*[<"]\w+[>"]/,
        /namespace\s+\w+/,
        /class\s+\w+/,
        /struct\s+\w+/,
        /template\s*<.*>/,
        /virtual\s+\w+/,
        /std::\w+/
      ],
      weight: 1.0
    },
    c: {
      extensions: ['.c', '.h'],
      keywords: ['#include', '#define', 'struct', 'typedef', 'static', 'extern'],
      patterns: [
        /#include\s*[<"]\w+\.h[>"]/,
        /#define\s+\w+/,
        /struct\s+\w+\s*{/,
        /typedef\s+\w+/,
        /static\s+\w+/,
        /extern\s+\w+/
      ],
      weight: 0.8
    },
    go: {
      extensions: ['.go'],
      keywords: ['package', 'import', 'func', 'var', 'const', 'type', 'interface'],
      patterns: [
        /package\s+\w+/,
        /import\s+[("]\w+[")\s]/,
        /func\s+\w+\s*\(/,
        /var\s+\w+\s+\w+/,
        /type\s+\w+\s+struct/,
        /interface\s*{/,
        /go\s+\w+\(/
      ],
      weight: 1.0
    },
    rust: {
      extensions: ['.rs'],
      keywords: ['fn', 'let', 'mut', 'struct', 'enum', 'impl', 'trait', 'use'],
      patterns: [
        /fn\s+\w+\s*\(/,
        /let\s+(mut\s+)?\w+/,
        /struct\s+\w+/,
        /enum\s+\w+/,
        /impl\s+\w+/,
        /trait\s+\w+/,
        /use\s+[\w:]+;/
      ],
      weight: 1.0
    },
    php: {
      extensions: ['.php', '.phtml'],
      keywords: ['<?php', 'function', 'class', 'namespace', 'use', 'extends', 'implements'],
      patterns: [
        /<\?php/,
        /function\s+\w+\s*\(/,
        /class\s+\w+/,
        /namespace\s+[\w\\]+;/,
        /use\s+[\w\\]+;/,
        /extends\s+\w+/,
        /\$\w+/
      ],
      weight: 1.0
    },
    ruby: {
      extensions: ['.rb', '.rake'],
      keywords: ['def', 'class', 'module', 'require', 'include', 'extend', 'end'],
      patterns: [
        /def\s+\w+/,
        /class\s+\w+/,
        /module\s+\w+/,
        /require\s+['"][^'"]+['"]/,
        /include\s+\w+/,
        /end\s*$/,
        /@\w+/
      ],
      weight: 1.0
    },
    swift: {
      extensions: ['.swift'],
      keywords: ['func', 'class', 'struct', 'enum', 'protocol', 'var', 'let'],
      patterns: [
        /func\s+\w+\s*\(/,
        /class\s+\w+/,
        /struct\s+\w+/,
        /enum\s+\w+/,
        /protocol\s+\w+/,
        /var\s+\w+:/,
        /let\s+\w+\s*=/
      ],
      weight: 1.0
    },
    kotlin: {
      extensions: ['.kt', '.kts'],
      keywords: ['fun', 'class', 'interface', 'object', 'val', 'var', 'package'],
      patterns: [
        /fun\s+\w+\s*\(/,
        /class\s+\w+/,
        /interface\s+\w+/,
        /object\s+\w+/,
        /val\s+\w+\s*=/,
        /var\s+\w+\s*=/,
        /package\s+[\w.]+/
      ],
      weight: 1.0
    }
  };

  private static readonly FRAMEWORK_PATTERNS = {
    react: {
      patterns: [
        /import\s+React/,
        /from\s+['"]react['"]/,
        /React\.Component/,
        /useState\s*\(/,
        /useEffect\s*\(/,
        /JSX\.Element/,
        /<\w+[^>]*>/
      ],
      files: ['package.json'],
      dependencies: ['react', 'react-dom'],
      weight: 1.5
    },
    vue: {
      patterns: [
        /<template>/,
        /<script>/,
        /<style>/,
        /Vue\.component/,
        /export\s+default\s*{/,
        /@click\s*=/,
        /v-if\s*=/
      ],
      files: ['vue.config.js', 'package.json'],
      dependencies: ['vue'],
      weight: 1.5
    },
    angular: {
      patterns: [
        /import\s+.*@angular/,
        /@Component\s*\(/,
        /@Injectable\s*\(/,
        /@NgModule\s*\(/,
        /templateUrl\s*:/,
        /styleUrls\s*:/
      ],
      files: ['angular.json', 'package.json'],
      dependencies: ['@angular/core'],
      weight: 1.5
    },
    express: {
      patterns: [
        /require\s*\(\s*['"]express['"]/,
        /from\s+['"]express['"]/,
        /app\.get\s*\(/,
        /app\.post\s*\(/,
        /app\.listen\s*\(/,
        /middleware/
      ],
      files: ['package.json'],
      dependencies: ['express'],
      weight: 1.3
    },
    django: {
      patterns: [
        /from\s+django/,
        /import\s+django/,
        /django\.conf/,
        /models\.Model/,
        /forms\.Form/,
        /HttpResponse/
      ],
      files: ['manage.py', 'settings.py', 'requirements.txt'],
      dependencies: ['django'],
      weight: 1.3
    },
    flask: {
      patterns: [
        /from\s+flask/,
        /import\s+Flask/,
        /app\s*=\s*Flask/,
        /@app\.route/,
        /render_template/,
        /request\.form/
      ],
      files: ['requirements.txt'],
      dependencies: ['flask'],
      weight: 1.3
    }
  };

  /**
   * Detect programming languages in project files
   */
  async detectLanguages(files: ProjectFile[]): Promise<LanguageStats[]> {
    const languageStats = new Map<string, LanguageStats>();
    const extensionCounts = new Map<string, number>();

    // Count files by extension
    for (const file of files) {
      if (file.isDirectory) continue;

      const ext = path.extname(file.relativePath).toLowerCase();
      if (ext) {
        extensionCounts.set(ext, (extensionCounts.get(ext) || 0) + 1);
      }
    }

    // Analyze each language pattern
    for (const [langName, langData] of Object.entries(LanguageDetector.LANGUAGE_PATTERNS)) {
      const stats: LanguageStats = {
        language: langName,
        fileCount: 0,
        lineCount: 0,
        size: 0,
        confidence: 0,
        extensions: langData.extensions,
        usage: 'minimal'
      };

      // Count files by extension
      for (const ext of langData.extensions) {
        const count = extensionCounts.get(ext) || 0;
        stats.fileCount += count;
      }

      if (stats.fileCount > 0) {
        // Calculate file size and line count
        for (const file of files) {
          if (file.isDirectory) continue;
          
          const ext = path.extname(file.relativePath).toLowerCase();
          if (langData.extensions.includes(ext)) {
            stats.size += file.size;
            
            // Estimate line count (average 50 characters per line)
            stats.lineCount += Math.ceil(file.size / 50);
          }
        }

        // Analyze file content for language patterns
        let patternMatches = 0;
        const sampleFiles = files
          .filter(f => !f.isDirectory && langData.extensions.includes(path.extname(f.relativePath).toLowerCase()))
          .slice(0, 5); // Sample first 5 files

        for (const file of sampleFiles) {
          try {
            if (file.extractedContent) {
              const content = file.extractedContent;
              for (const pattern of langData.patterns) {
                if (pattern.test(content)) {
                  patternMatches++;
                }
              }
            }
          } catch (error) {
            // Skip files that can't be read
          }
        }

        // Calculate confidence based on file count, size, and pattern matches
        const fileRatio = stats.fileCount / files.length;
        const sizeRatio = stats.size / files.reduce((sum, f) => sum + f.size, 0);
        const patternScore = sampleFiles.length > 0 ? patternMatches / (sampleFiles.length * langData.patterns.length) : 0;
        
        stats.confidence = Math.min(
          (fileRatio * 0.4 + sizeRatio * 0.3 + patternScore * 0.3) * langData.weight,
          1.0
        );

        // Determine usage level
        if (stats.confidence > 0.6 || stats.fileCount > files.length * 0.3) {
          stats.usage = 'primary';
        } else if (stats.confidence > 0.2 || stats.fileCount > 3) {
          stats.usage = 'secondary';
        }

        languageStats.set(langName, stats);
      }
    }

    // Convert to array and sort by confidence
    return Array.from(languageStats.values())
      .filter(stats => stats.confidence > 0.1)
      .sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Detect frameworks and libraries used in the project
   */
  async detectFrameworks(files: ProjectFile[], projectPath: string): Promise<TechnologyInfo[]> {
    const frameworks: TechnologyInfo[] = [];
    
    for (const [frameworkName, frameworkData] of Object.entries(LanguageDetector.FRAMEWORK_PATTERNS)) {
      let confidence = 0;
      let evidence: string[] = [];

      // Check for framework-specific files
      if (frameworkData.files) {
        for (const fileName of frameworkData.files) {
          const hasFile = files.some(f => f.relativePath === fileName);
          if (hasFile) {
            confidence += 0.3;
            evidence.push(`Has ${fileName}`);
          }
        }
      }

      // Check for dependencies in package.json
      if (frameworkData.dependencies) {
        const packageJsonFile = files.find(f => f.relativePath === 'package.json');
        if (packageJsonFile && packageJsonFile.extractedContent) {
          try {
            const packageJson = JSON.parse(packageJsonFile.extractedContent);
            const allDeps = {
              ...packageJson.dependencies,
              ...packageJson.devDependencies
            };

            for (const dep of frameworkData.dependencies) {
              if (allDeps[dep]) {
                confidence += 0.4;
                evidence.push(`Dependency: ${dep}@${allDeps[dep]}`);
              }
            }
          } catch (error) {
            // Invalid JSON
          }
        }
      }

      // Check for patterns in source files
      let patternMatches = 0;
      const sourceFiles = files
        .filter(f => !f.isDirectory && f.extractedContent && f.type === FileType.SOURCE_CODE)
        .slice(0, 10); // Sample files

      for (const file of sourceFiles) {
        for (const pattern of frameworkData.patterns) {
          if (pattern.test(file.extractedContent!)) {
            patternMatches++;
          }
        }
      }

      if (sourceFiles.length > 0) {
        const patternScore = patternMatches / (sourceFiles.length * frameworkData.patterns.length);
        confidence += patternScore * 0.5;
      }

      confidence = Math.min(confidence * frameworkData.weight, 1.0);

      if (confidence > 0.2) {
        frameworks.push({
          name: frameworkName,
          confidence,
          files: evidence,
          usage: confidence > 0.7 ? 'primary' : confidence > 0.4 ? 'secondary' : 'minimal'
        });
      }
    }

    return frameworks.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Perform detailed syntax analysis on source files
   */
  async analyzeSyntax(files: ProjectFile[], language: string): Promise<SyntaxAnalysis> {
    const analysis: SyntaxAnalysis = {
      complexity: 0,
      functions: [],
      classes: [],
      imports: [],
      exports: [],
      dependencies: [],
      documentation: [],
      testFiles: false,
      buildFiles: false
    };

    const sourceFiles = files.filter(f => 
      !f.isDirectory && 
      f.language === language && 
      f.extractedContent &&
      f.type === FileType.SOURCE_CODE
    );

    let totalComplexity = 0;
    let fileCount = 0;

    for (const file of sourceFiles) {
      if (!file.extractedContent) continue;

      const content = file.extractedContent;
      fileCount++;

      // Check for test files
      if (file.relativePath.includes('test') || file.relativePath.includes('spec')) {
        analysis.testFiles = true;
      }

      // Check for build files
      if (['build', 'dist', 'target', 'bin'].some(dir => file.relativePath.includes(dir))) {
        analysis.buildFiles = true;
      }

      // Language-specific analysis
      switch (language) {
        case 'javascript':
        case 'typescript':
          this.analyzeJavaScriptSyntax(content, analysis);
          break;
        case 'python':
          this.analyzePythonSyntax(content, analysis);
          break;
        case 'java':
          this.analyzeJavaSyntax(content, analysis);
          break;
        case 'csharp':
          this.analyzeCSharpSyntax(content, analysis);
          break;
        default:
          this.analyzeGenericSyntax(content, analysis);
      }

      // Calculate complexity (simplified)
      const lines = content.split('\n');
      let fileComplexity = 0;
      
      for (const line of lines) {
        const trimmed = line.trim();
        // Count control structures, loops, and conditions
        if (/\b(if|else|while|for|switch|case|try|catch|finally)\b/.test(trimmed)) {
          fileComplexity++;
        }
        // Count function calls
        if (/\w+\s*\(/.test(trimmed)) {
          fileComplexity += 0.1;
        }
      }

      totalComplexity += fileComplexity;
    }

    analysis.complexity = fileCount > 0 ? totalComplexity / fileCount : 0;

    // Remove duplicates and limit results
    analysis.functions = [...new Set(analysis.functions)].slice(0, 50);
    analysis.classes = [...new Set(analysis.classes)].slice(0, 20);
    analysis.imports = [...new Set(analysis.imports)].slice(0, 30);
    analysis.exports = [...new Set(analysis.exports)].slice(0, 30);
    analysis.dependencies = [...new Set(analysis.dependencies)].slice(0, 50);

    return analysis;
  }

  private analyzeJavaScriptSyntax(content: string, analysis: SyntaxAnalysis): void {
    // Extract functions
    const functionMatches = content.match(/(?:function\s+(\w+)|(\w+)\s*=\s*(?:function|\([^)]*\)\s*=>)|class\s+(\w+))/g);
    if (functionMatches) {
      functionMatches.forEach(match => {
        const funcName = match.match(/\w+/)?.[0];
        if (funcName && !['function', 'class'].includes(funcName)) {
          analysis.functions.push(funcName);
        }
      });
    }

    // Extract classes
    const classMatches = content.match(/class\s+(\w+)/g);
    if (classMatches) {
      classMatches.forEach(match => {
        const className = match.match(/class\s+(\w+)/)?.[1];
        if (className) {
          analysis.classes.push(className);
        }
      });
    }

    // Extract imports
    const importMatches = content.match(/import\s+.*?from\s+['"`]([^'"`]+)['"`]/g);
    if (importMatches) {
      importMatches.forEach(match => {
        const moduleName = match.match(/from\s+['"`]([^'"`]+)['"`]/)?.[1];
        if (moduleName) {
          analysis.imports.push(moduleName);
          if (!moduleName.startsWith('.') && !moduleName.startsWith('/')) {
            analysis.dependencies.push(moduleName.split('/')[0]);
          }
        }
      });
    }

    // Extract exports
    const exportMatches = content.match(/export\s+(?:default\s+)?(?:class|function|const|let|var)\s+(\w+)/g);
    if (exportMatches) {
      exportMatches.forEach(match => {
        const exportName = match.match(/(\w+)$/)?.[1];
        if (exportName) {
          analysis.exports.push(exportName);
        }
      });
    }

    // Extract JSDoc comments
    const jsdocMatches = content.match(/\/\*\*[\s\S]*?\*\//g);
    if (jsdocMatches) {
      analysis.documentation.push(...jsdocMatches.slice(0, 10));
    }
  }

  private analyzePythonSyntax(content: string, analysis: SyntaxAnalysis): void {
    // Extract functions
    const functionMatches = content.match(/def\s+(\w+)\s*\(/g);
    if (functionMatches) {
      functionMatches.forEach(match => {
        const funcName = match.match(/def\s+(\w+)/)?.[1];
        if (funcName) {
          analysis.functions.push(funcName);
        }
      });
    }

    // Extract classes
    const classMatches = content.match(/class\s+(\w+)(?:\([^)]*\))?:/g);
    if (classMatches) {
      classMatches.forEach(match => {
        const className = match.match(/class\s+(\w+)/)?.[1];
        if (className) {
          analysis.classes.push(className);
        }
      });
    }

    // Extract imports
    const importMatches = content.match(/(?:import\s+(\w+)|from\s+(\w+)\s+import)/g);
    if (importMatches) {
      importMatches.forEach(match => {
        const moduleName = match.match(/(?:import\s+(\w+)|from\s+(\w+))/)?.[1] || match.match(/(?:import\s+(\w+)|from\s+(\w+))/)?.[2];
        if (moduleName) {
          analysis.imports.push(moduleName);
          if (!moduleName.startsWith('.')) {
            analysis.dependencies.push(moduleName);
          }
        }
      });
    }

    // Extract docstrings
    const docstringMatches = content.match(/"""[\s\S]*?"""|'''[\s\S]*?'''/g);
    if (docstringMatches) {
      analysis.documentation.push(...docstringMatches.slice(0, 10));
    }
  }

  private analyzeJavaSyntax(content: string, analysis: SyntaxAnalysis): void {
    // Extract classes
    const classMatches = content.match(/(?:public\s+)?class\s+(\w+)/g);
    if (classMatches) {
      classMatches.forEach(match => {
        const className = match.match(/class\s+(\w+)/)?.[1];
        if (className) {
          analysis.classes.push(className);
        }
      });
    }

    // Extract methods
    const methodMatches = content.match(/(?:public|private|protected)\s+(?:static\s+)?(?:\w+\s+)*(\w+)\s*\(/g);
    if (methodMatches) {
      methodMatches.forEach(match => {
        const methodName = match.match(/(\w+)\s*\($/)?.[1];
        if (methodName && methodName !== 'class') {
          analysis.functions.push(methodName);
        }
      });
    }

    // Extract imports
    const importMatches = content.match(/import\s+([\w.]+);/g);
    if (importMatches) {
      importMatches.forEach(match => {
        const importName = match.match(/import\s+([\w.]+)/)?.[1];
        if (importName) {
          analysis.imports.push(importName);
          const packageName = importName.split('.')[0];
          if (!['java', 'javax'].includes(packageName)) {
            analysis.dependencies.push(packageName);
          }
        }
      });
    }

    // Extract Javadoc comments
    const javadocMatches = content.match(/\/\*\*[\s\S]*?\*\//g);
    if (javadocMatches) {
      analysis.documentation.push(...javadocMatches.slice(0, 10));
    }
  }

  private analyzeCSharpSyntax(content: string, analysis: SyntaxAnalysis): void {
    // Extract classes
    const classMatches = content.match(/(?:public\s+)?class\s+(\w+)/g);
    if (classMatches) {
      classMatches.forEach(match => {
        const className = match.match(/class\s+(\w+)/)?.[1];
        if (className) {
          analysis.classes.push(className);
        }
      });
    }

    // Extract methods
    const methodMatches = content.match(/(?:public|private|protected)\s+(?:static\s+)?(?:\w+\s+)*(\w+)\s*\(/g);
    if (methodMatches) {
      methodMatches.forEach(match => {
        const methodName = match.match(/(\w+)\s*\($/)?.[1];
        if (methodName && methodName !== 'class') {
          analysis.functions.push(methodName);
        }
      });
    }

    // Extract using statements
    const usingMatches = content.match(/using\s+([\w.]+);/g);
    if (usingMatches) {
      usingMatches.forEach(match => {
        const usingName = match.match(/using\s+([\w.]+)/)?.[1];
        if (usingName) {
          analysis.imports.push(usingName);
          if (!usingName.startsWith('System')) {
            analysis.dependencies.push(usingName.split('.')[0]);
          }
        }
      });
    }

    // Extract XML documentation
    const xmlDocMatches = content.match(/\/\/\/\s*<[\s\S]*?>/g);
    if (xmlDocMatches) {
      analysis.documentation.push(...xmlDocMatches.slice(0, 10));
    }
  }

  private analyzeGenericSyntax(content: string, analysis: SyntaxAnalysis): void {
    // Generic function detection
    const genericFunctions = content.match(/\b\w+\s*\(/g);
    if (genericFunctions) {
      genericFunctions.forEach(match => {
        const funcName = match.match(/\b(\w+)\s*\(/)?.[1];
        if (funcName && funcName.length > 2) {
          analysis.functions.push(funcName);
        }
      });
    }

    // Generic comment extraction
    const comments = content.match(/\/\*[\s\S]*?\*\/|\/\/.*$/gm);
    if (comments) {
      analysis.documentation.push(...comments.slice(0, 5));
    }
  }
}