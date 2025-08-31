import * as fs from 'fs-extra';
import * as path from 'path';
import { ProjectFile, FileType } from '../../types';

export interface DocumentationInfo {
  type: 'readme' | 'changelog' | 'license' | 'comment' | 'docstring' | 'api_doc';
  content: string;
  language: string;
  source: string;
  sections: DocumentationSection[];
  metadata: Record<string, any>;
}

export interface DocumentationSection {
  title: string;
  level: number;
  content: string;
  startLine: number;
  endLine: number;
}

export interface CodeDocumentation {
  functions: FunctionDoc[];
  classes: ClassDoc[];
  interfaces: InterfaceDoc[];
  modules: ModuleDoc[];
  apiEndpoints: ApiEndpoint[];
}

export interface FunctionDoc {
  name: string;
  description: string;
  parameters: Parameter[];
  returnType: string;
  examples: string[];
  source: string;
  line: number;
}

export interface ClassDoc {
  name: string;
  description: string;
  methods: FunctionDoc[];
  properties: PropertyDoc[];
  inheritance: string[];
  source: string;
  line: number;
}

export interface InterfaceDoc {
  name: string;
  description: string;
  methods: FunctionDoc[];
  properties: PropertyDoc[];
  source: string;
  line: number;
}

export interface ModuleDoc {
  name: string;
  description: string;
  exports: string[];
  imports: string[];
  source: string;
}

export interface PropertyDoc {
  name: string;
  type: string;
  description: string;
  defaultValue?: string;
}

export interface Parameter {
  name: string;
  type: string;
  description: string;
  optional: boolean;
  defaultValue?: string;
}

export interface ApiEndpoint {
  method: string;
  path: string;
  description: string;
  parameters: Parameter[];
  responses: ApiResponse[];
  source: string;
  line: number;
}

export interface ApiResponse {
  status: number;
  description: string;
  schema?: string;
}

export class DocumentationParser {
  /**
   * Parse all documentation from project files
   */
  async parseDocumentation(files: ProjectFile[], projectPath: string): Promise<DocumentationInfo[]> {
    const documentation: DocumentationInfo[] = [];

    // Parse standalone documentation files
    const docFiles = files.filter(f => this.isDocumentationFile(f));
    for (const file of docFiles) {
      const docInfo = await this.parseDocumentationFile(file, projectPath);
      if (docInfo) {
        documentation.push(docInfo);
      }
    }

    // Parse inline documentation from source files
    const sourceFiles = files.filter(f => f.type === FileType.SOURCE_CODE && f.extractedContent);
    for (const file of sourceFiles) {
      const inlineDocs = await this.parseInlineDocumentation(file);
      documentation.push(...inlineDocs);
    }

    return documentation;
  }

  /**
   * Check if file is a documentation file
   */
  private isDocumentationFile(file: ProjectFile): boolean {
    const fileName = path.basename(file.relativePath).toLowerCase();
    const ext = path.extname(file.relativePath).toLowerCase();

    const docFiles = [
      'readme', 'readme.md', 'readme.txt', 'readme.rst',
      'changelog', 'changelog.md', 'changes.md', 'history.md',
      'license', 'license.md', 'license.txt', 'copying',
      'contributing', 'contributing.md', 'contribute.md',
      'authors', 'authors.md', 'contributors.md',
      'install', 'installation.md', 'setup.md',
      'usage.md', 'api.md', 'docs.md'
    ];

    const docExtensions = ['.md', '.rst', '.txt', '.adoc', '.asciidoc'];

    return docFiles.some(doc => fileName.startsWith(doc)) || 
           docExtensions.includes(ext) ||
           file.relativePath.includes('/docs/') ||
           file.relativePath.includes('/documentation/');
  }

  /**
   * Parse a standalone documentation file
   */
  private async parseDocumentationFile(file: ProjectFile, projectPath: string): Promise<DocumentationInfo | null> {
    if (!file.extractedContent) {
      try {
        const content = await fs.readFile(file.fullPath, 'utf-8');
        file.extractedContent = content;
      } catch (error) {
        return null;
      }
    }

    const fileName = path.basename(file.relativePath).toLowerCase();
    const ext = path.extname(file.relativePath).toLowerCase();
    
    let type: DocumentationInfo['type'] = 'readme';
    if (fileName.includes('changelog') || fileName.includes('changes')) {
      type = 'changelog';
    } else if (fileName.includes('license') || fileName.includes('copying')) {
      type = 'license';
    } else if (fileName.includes('api')) {
      type = 'api_doc';
    }

    const sections = this.parseDocumentationSections(file.extractedContent, ext);
    const metadata = this.extractDocumentationMetadata(file.extractedContent, type);

    return {
      type,
      content: file.extractedContent,
      language: this.detectDocumentationLanguage(ext),
      source: file.relativePath,
      sections,
      metadata
    };
  }

  /**
   * Parse inline documentation from source code
   */
  private async parseInlineDocumentation(file: ProjectFile): Promise<DocumentationInfo[]> {
    const documentation: DocumentationInfo[] = [];
    
    if (!file.extractedContent || !file.language) {
      return documentation;
    }

    const comments = this.extractComments(file.extractedContent, file.language);
    const docstrings = this.extractDocstrings(file.extractedContent, file.language);

    for (const comment of comments) {
      if (comment.content.length > 50) { // Only significant comments
        documentation.push({
          type: 'comment',
          content: comment.content,
          language: file.language,
          source: `${file.relativePath}:${comment.line}`,
          sections: [],
          metadata: { line: comment.line, type: comment.type }
        });
      }
    }

    for (const docstring of docstrings) {
      documentation.push({
        type: 'docstring',
        content: docstring.content,
        language: file.language,
        source: `${file.relativePath}:${docstring.line}`,
        sections: this.parseDocstringSections(docstring.content),
        metadata: { 
          line: docstring.line, 
          context: docstring.context,
          format: docstring.format 
        }
      });
    }

    return documentation;
  }

  /**
   * Parse documentation sections from content
   */
  private parseDocumentationSections(content: string, ext: string): DocumentationSection[] {
    const sections: DocumentationSection[] = [];
    const lines = content.split('\n');

    let currentSection: DocumentationSection | null = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let headerMatch: RegExpMatchArray | null = null;
      let level = 0;

      // Parse different header formats
      if (ext === '.md') {
        headerMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headerMatch) {
          level = headerMatch[1].length;
        }
      } else if (ext === '.rst') {
        // RestructuredText headers
        if (i + 1 < lines.length) {
          const nextLine = lines[i + 1];
          if (/^=+$/.test(nextLine)) {
            headerMatch = [line, '', line];
            level = 1;
          } else if (/^-+$/.test(nextLine)) {
            headerMatch = [line, '', line];
            level = 2;
          } else if (/^\~+$/.test(nextLine)) {
            headerMatch = [line, '', line];
            level = 3;
          }
        }
      } else {
        // Plain text - look for capitalized lines
        if (/^[A-Z][A-Z\s]+$/.test(line.trim()) && line.trim().length > 3) {
          headerMatch = [line, '', line.trim()];
          level = 1;
        }
      }

      if (headerMatch) {
        // Save previous section
        if (currentSection) {
          currentSection.endLine = i - 1;
          sections.push(currentSection);
        }

        // Start new section
        currentSection = {
          title: headerMatch[2] || headerMatch[0],
          level,
          content: '',
          startLine: i,
          endLine: i
        };
      } else if (currentSection) {
        // Add content to current section
        currentSection.content += line + '\n';
      }
    }

    // Add final section
    if (currentSection) {
      currentSection.endLine = lines.length - 1;
      sections.push(currentSection);
    }

    return sections;
  }

  /**
   * Extract comments from source code
   */
  private extractComments(content: string, language: string): Array<{content: string; line: number; type: string}> {
    const comments: Array<{content: string; line: number; type: string}> = [];
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let comment: {content: string; line: number; type: string} | null = null;

      switch (language) {
        case 'javascript':
        case 'typescript':
        case 'java':
        case 'csharp':
        case 'cpp':
          // Single line comments
          const singleLineMatch = line.match(/\/\/\s*(.+)$/);
          if (singleLineMatch) {
            comment = {
              content: singleLineMatch[1].trim(),
              line: i + 1,
              type: 'single-line'
            };
          }

          // Multi-line comments
          const multiLineStart = line.match(/\/\*(.*)/);
          if (multiLineStart) {
            let commentContent = multiLineStart[1];
            let j = i;
            
            while (j < lines.length && !lines[j].includes('*/')) {
              if (j > i) {
                commentContent += '\n' + lines[j].replace(/^\s*\*/, '').trim();
              }
              j++;
            }
            
            if (j < lines.length) {
              const endPart = lines[j].match(/^(.*?)\*\//);
              if (endPart) {
                commentContent += '\n' + endPart[1].replace(/^\s*\*/, '').trim();
              }
            }

            comment = {
              content: commentContent.trim(),
              line: i + 1,
              type: 'multi-line'
            };
            i = j; // Skip processed lines
          }
          break;

        case 'python':
          // Python comments
          const pythonMatch = line.match(/#\s*(.+)$/);
          if (pythonMatch) {
            comment = {
              content: pythonMatch[1].trim(),
              line: i + 1,
              type: 'single-line'
            };
          }
          break;

        case 'ruby':
          // Ruby comments
          const rubyMatch = line.match(/#\s*(.+)$/);
          if (rubyMatch) {
            comment = {
              content: rubyMatch[1].trim(),
              line: i + 1,
              type: 'single-line'
            };
          }
          break;
      }

      if (comment && comment.content.length > 5) {
        comments.push(comment);
      }
    }

    return comments;
  }

  /**
   * Extract docstrings and documentation comments
   */
  private extractDocstrings(content: string, language: string): Array<{content: string; line: number; context: string; format: string}> {
    const docstrings: Array<{content: string; line: number; context: string; format: string}> = [];
    const lines = content.split('\n');

    switch (language) {
      case 'python':
        // Python docstrings
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          
          // Triple quote docstrings
          if (line.includes('"""') || line.includes("'''")) {
            const quote = line.includes('"""') ? '"""' : "'''";
            const startIndex = line.indexOf(quote);
            let docContent = line.substring(startIndex + 3);
            let j = i;

            // Find context (function/class name)
            let context = 'module';
            for (let k = i - 1; k >= 0; k--) {
              const prevLine = lines[k].trim();
              if (prevLine.startsWith('def ') || prevLine.startsWith('class ')) {
                context = prevLine.split(' ')[1].split('(')[0].split(':')[0];
                break;
              }
            }

            // Collect multi-line docstring
            while (j < lines.length && !lines[j].includes(quote + quote + quote)) {
              if (j > i) {
                docContent += '\n' + lines[j];
              }
              j++;
            }

            if (j < lines.length) {
              const endPart = lines[j].substring(0, lines[j].indexOf(quote + quote + quote));
              docContent += '\n' + endPart;
            }

            docstrings.push({
              content: docContent.trim(),
              line: i + 1,
              context,
              format: 'python-docstring'
            });
            i = j;
          }
        }
        break;

      case 'javascript':
      case 'typescript':
        // JSDoc comments
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          
          if (line.includes('/**')) {
            let docContent = '';
            let j = i;
            let context = 'unknown';

            // Find context
            for (let k = i + 1; k < Math.min(i + 5, lines.length); k++) {
              const nextLine = lines[k].trim();
              if (nextLine.startsWith('function ') || nextLine.startsWith('class ') || 
                  nextLine.includes('= function') || nextLine.includes('=>')) {
                const match = nextLine.match(/(?:function\s+(\w+)|class\s+(\w+)|(\w+)\s*[=:])/);
                if (match) {
                  context = match[1] || match[2] || match[3];
                }
                break;
              }
            }

            // Collect JSDoc content
            while (j < lines.length && !lines[j].includes('*/')) {
              const cleanLine = lines[j].replace(/^\s*\*/, '').trim();
              if (cleanLine) {
                docContent += cleanLine + '\n';
              }
              j++;
            }

            if (j < lines.length) {
              const endPart = lines[j].substring(0, lines[j].indexOf('*/'));
              const cleanEndPart = endPart.replace(/^\s*\*/, '').trim();
              if (cleanEndPart) {
                docContent += cleanEndPart;
              }
            }

            docstrings.push({
              content: docContent.trim(),
              line: i + 1,
              context,
              format: 'jsdoc'
            });
            i = j;
          }
        }
        break;
    }

    return docstrings;
  }

  /**
   * Parse sections from docstring content
   */
  private parseDocstringSections(content: string): DocumentationSection[] {
    const sections: DocumentationSection[] = [];
    const lines = content.split('\n');
    
    let currentSection: DocumentationSection | null = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Common docstring section headers
      const sectionHeaders = [
        'Args:', 'Arguments:', 'Parameters:', 'Params:',
        'Returns:', 'Return:', 'Yields:', 'Yield:',
        'Raises:', 'Throws:', 'Except:', 'Exceptions:',
        'Example:', 'Examples:', 'Usage:',
        'Note:', 'Notes:', 'Warning:', 'Warnings:',
        'See Also:', 'References:', 'Todo:'
      ];

      const isHeader = sectionHeaders.some(header => 
        line.toLowerCase().startsWith(header.toLowerCase())
      );

      if (isHeader) {
        if (currentSection) {
          currentSection.endLine = i - 1;
          sections.push(currentSection);
        }

        currentSection = {
          title: line.replace(':', ''),
          level: 1,
          content: '',
          startLine: i,
          endLine: i
        };
      } else if (currentSection) {
        currentSection.content += line + '\n';
      }
    }

    if (currentSection) {
      currentSection.endLine = lines.length - 1;
      sections.push(currentSection);
    }

    return sections;
  }

  /**
   * Extract metadata from documentation
   */
  private extractDocumentationMetadata(content: string, type: DocumentationInfo['type']): Record<string, any> {
    const metadata: Record<string, any> = {};

    // Extract common metadata patterns
    const patterns = {
      version: /version:?\s*([^\n]+)/i,
      author: /author:?\s*([^\n]+)/i,
      license: /license:?\s*([^\n]+)/i,
      homepage: /homepage:?\s*([^\n]+)/i,
      repository: /repository:?\s*([^\n]+)/i,
      description: /description:?\s*([^\n]+)/i
    };

    for (const [key, pattern] of Object.entries(patterns)) {
      const match = content.match(pattern);
      if (match) {
        metadata[key] = match[1].trim();
      }
    }

    // Extract badges and shields for README
    if (type === 'readme') {
      const badges = content.match(/!\[.*?\]\(.*?\)/g);
      if (badges) {
        metadata.badges = badges;
      }
    }

    // Extract table of contents
    const tocMatch = content.match(/(?:Table of Contents|TOC|Contents)[\s\S]*?(?=\n#|\n\n|\Z)/i);
    if (tocMatch) {
      metadata.tableOfContents = tocMatch[0];
    }

    return metadata;
  }

  /**
   * Detect documentation language/format
   */
  private detectDocumentationLanguage(ext: string): string {
    const languageMap: Record<string, string> = {
      '.md': 'markdown',
      '.rst': 'restructuredtext',
      '.txt': 'plaintext',
      '.adoc': 'asciidoc',
      '.asciidoc': 'asciidoc'
    };

    return languageMap[ext] || 'plaintext';
  }

  /**
   * Extract API documentation from source code
   */
  async extractApiDocumentation(files: ProjectFile[]): Promise<CodeDocumentation> {
    const documentation: CodeDocumentation = {
      functions: [],
      classes: [],
      interfaces: [],
      modules: [],
      apiEndpoints: []
    };

    for (const file of files) {
      if (file.type === FileType.SOURCE_CODE && file.extractedContent) {
        switch (file.language) {
          case 'javascript':
          case 'typescript':
            this.extractJavaScriptApiDocs(file.extractedContent, file.relativePath, documentation);
            break;
          case 'python':
            this.extractPythonApiDocs(file.extractedContent, file.relativePath, documentation);
            break;
          case 'java':
            this.extractJavaApiDocs(file.extractedContent, file.relativePath, documentation);
            break;
        }
      }
    }

    return documentation;
  }

  private extractJavaScriptApiDocs(content: string, source: string, docs: CodeDocumentation): void {
    const lines = content.split('\n');
    
    // Extract functions with JSDoc
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Look for function declarations
      const funcMatch = line.match(/(?:function\s+(\w+)|(\w+)\s*[=:]\s*(?:function|\([^)]*\)\s*=>))/);
      if (funcMatch) {
        const funcName = funcMatch[1] || funcMatch[2];
        
        // Look for JSDoc above
        let docComment = '';
        for (let j = i - 1; j >= 0; j--) {
          const prevLine = lines[j];
          if (prevLine.includes('/**')) {
            // Collect JSDoc
            let k = j;
            while (k <= i - 1) {
              docComment = lines[k].replace(/^\s*\*/, '').trim() + '\n' + docComment;
              k++;
            }
            break;
          }
          if (!prevLine.trim().startsWith('*') && !prevLine.trim().startsWith('//')) {
            break;
          }
        }

        if (docComment.length > 10) {
          docs.functions.push({
            name: funcName,
            description: this.extractDescription(docComment),
            parameters: this.extractParameters(docComment),
            returnType: this.extractReturnType(docComment),
            examples: this.extractExamples(docComment),
            source,
            line: i + 1
          });
        }
      }
    }
  }

  private extractPythonApiDocs(content: string, source: string, docs: CodeDocumentation): void {
    // Similar implementation for Python docstrings
    // This would parse Python function definitions and their docstrings
  }

  private extractJavaApiDocs(content: string, source: string, docs: CodeDocumentation): void {
    // Similar implementation for Java Javadoc
    // This would parse Java method definitions and their Javadoc comments
  }

  private extractDescription(docComment: string): string {
    const lines = docComment.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('@') && !trimmed.startsWith('*')) {
        return trimmed;
      }
    }
    return '';
  }

  private extractParameters(docComment: string): Parameter[] {
    const parameters: Parameter[] = [];
    const paramMatches = docComment.match(/@param\s+{([^}]+)}\s+(\w+)\s+(.+)/g);
    
    if (paramMatches) {
      for (const match of paramMatches) {
        const parts = match.match(/@param\s+{([^}]+)}\s+(\w+)\s+(.+)/);
        if (parts) {
          parameters.push({
            name: parts[2],
            type: parts[1],
            description: parts[3],
            optional: parts[1].includes('?') || parts[3].includes('optional')
          });
        }
      }
    }

    return parameters;
  }

  private extractReturnType(docComment: string): string {
    const returnMatch = docComment.match(/@returns?\s+{([^}]+)}/);
    return returnMatch ? returnMatch[1] : 'void';
  }

  private extractExamples(docComment: string): string[] {
    const examples: string[] = [];
    const exampleMatch = docComment.match(/@example([\s\S]*?)(?=@|$)/);
    
    if (exampleMatch) {
      examples.push(exampleMatch[1].trim());
    }

    return examples;
  }
}