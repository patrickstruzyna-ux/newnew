import { jest, describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from '@jest/globals';
import * as fs from 'fs-extra';
import * as path from 'path';
import * as os from 'os';
import { FileScanner } from '../../main/scanner/FileScanner';
import { LanguageDetector } from '../../main/analyzer/LanguageDetector';
import { DependencyParser } from '../../main/analyzer/DependencyParser';
import { DocumentationParser } from '../../main/analyzer/DocumentationParser';
import { ConfigurationAnalyzer } from '../../main/analyzer/ConfigurationAnalyzer';
import { ExclusionPatternManager } from '../../main/config/ExclusionPatternManager';
import { ProjectType, FileType } from '../../types';

describe('FileScanner', () => {
  let fileScanner: FileScanner;
  let exclusionManager: ExclusionPatternManager;
  let testDir: string;
  let testProjectDir: string;

  beforeAll(async () => {
    // Create temporary test directory
    testDir = path.join(os.tmpdir(), 'project-inventory-tests', 'scanner');
    await fs.ensureDir(testDir);
    
    // Create test project structure
    testProjectDir = path.join(testDir, 'test-project');
    await setupTestProject();
  });

  afterAll(async () => {
    // Cleanup test directory
    await fs.remove(testDir);
  });

  beforeEach(() => {
    exclusionManager = new ExclusionPatternManager();
    fileScanner = new FileScanner(exclusionManager);
  });

  afterEach(() => {
    // Stop any active watchers
    fileScanner.stopWatching();
  });

  async function setupTestProject(): Promise<void> {
    await fs.ensureDir(testProjectDir);
    
    // Create package.json for Node.js project
    await fs.writeJson(path.join(testProjectDir, 'package.json'), {
      name: 'test-project',
      version: '1.0.0',
      dependencies: {
        'react': '^18.0.0',
        'typescript': '^4.8.0'
      },
      devDependencies: {
        'jest': '^29.0.0'
      }
    });

    // Create source files
    await fs.ensureDir(path.join(testProjectDir, 'src'));
    await fs.writeFile(
      path.join(testProjectDir, 'src', 'index.ts'),
      'export const greeting = "Hello World";'
    );
    await fs.writeFile(
      path.join(testProjectDir, 'src', 'utils.js'),
      'function helper() { return true; }'
    );

    // Create README
    await fs.writeFile(
      path.join(testProjectDir, 'README.md'),
      '# Test Project\n\nThis is a test project for unit testing.'
    );

    // Create node_modules (should be excluded)
    await fs.ensureDir(path.join(testProjectDir, 'node_modules', 'react'));
    await fs.writeFile(
      path.join(testProjectDir, 'node_modules', 'react', 'index.js'),
      'module.exports = React;'
    );

    // Create .git directory (should be excluded)
    await fs.ensureDir(path.join(testProjectDir, '.git'));
    await fs.writeFile(
      path.join(testProjectDir, '.git', 'config'),
      '[core]\n\trepositoryformatversion = 0'
    );
  }

  describe('Project Detection', () => {
    it('should detect Node.js project by package.json', async () => {
      const projects = await fileScanner.scanDirectory(testProjectDir);
      
      expect(projects).toHaveLength(1);
      expect(projects[0].type).toBe(ProjectType.NODE);
      expect(projects[0].name).toBe('test-project');
      expect(projects[0].path).toBe(testProjectDir);
    });

    it('should detect React project from dependencies', async () => {
      const projects = await fileScanner.scanDirectory(testProjectDir);
      
      expect(projects[0].frameworks).toContain('React');
      expect(projects[0].dependencies).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'react' }),
          expect.objectContaining({ name: 'typescript' })
        ])
      );
    });

    it('should exclude specified patterns', async () => {
      const projects = await fileScanner.scanDirectory(testProjectDir);
      const project = projects[0];
      
      // Should not include node_modules or .git files
      const filePaths = project.files?.map(f => f.relativePath) || [];
      expect(filePaths).not.toContain('node_modules/react/index.js');
      expect(filePaths).not.toContain('.git/config');
    });

    it('should include source files', async () => {
      const projects = await fileScanner.scanDirectory(testProjectDir);
      const project = projects[0];
      
      const filePaths = project.files?.map(f => f.relativePath) || [];
      expect(filePaths).toContain('src/index.ts');
      expect(filePaths).toContain('src/utils.js');
      expect(filePaths).toContain('README.md');
      expect(filePaths).toContain('package.json');
    });
  });

  describe('File Watching', () => {
    it('should start and stop file watching', () => {
      fileScanner.startWatching(testProjectDir);
      expect(fileScanner.isWatching()).toBe(true);
      
      fileScanner.stopWatching();
      expect(fileScanner.isWatching()).toBe(false);
    });

    it('should emit events for file changes', (done) => {
      const testFile = path.join(testProjectDir, 'test-change.txt');
      
      fileScanner.on('fileAdded', (filePath) => {
        expect(filePath).toBe(testFile);
        done();
      });

      fileScanner.startWatching(testProjectDir);
      
      // Create a new file after a short delay
      setTimeout(async () => {
        await fs.writeFile(testFile, 'test content');
      }, 100);
    });
  });

  describe('Error Handling', () => {
    it('should handle non-existent directory', async () => {
      const nonExistentDir = path.join(testDir, 'non-existent');
      
      await expect(fileScanner.scanDirectory(nonExistentDir))
        .rejects.toThrow();
    });

    it('should handle permission errors gracefully', async () => {
      // This test might not work on all systems due to permission variations
      // Mock the fs.readdir to simulate permission error
      const originalReaddir = fs.readdir;
      jest.spyOn(fs, 'readdir').mockImplementation(() => {
        throw new Error('EACCES: permission denied');
      });

      const projects = await fileScanner.scanDirectory(testProjectDir);
      expect(projects).toEqual([]);

      // Restore original function
      (fs.readdir as jest.Mock).mockRestore();
    });
  });
});

describe('LanguageDetector', () => {
  let languageDetector: LanguageDetector;

  beforeEach(() => {
    languageDetector = new LanguageDetector();
  });

  describe('Language Detection', () => {
    it('should detect JavaScript files', () => {
      const result = languageDetector.detectLanguage('test.js', 'function test() { return true; }');
      expect(result.language).toBe('javascript');
      expect(result.confidence).toBeGreaterThan(0.8);
    });

    it('should detect TypeScript files', () => {
      const result = languageDetector.detectLanguage(
        'test.ts', 
        'interface User { name: string; age: number; }'
      );
      expect(result.language).toBe('typescript');
      expect(result.confidence).toBeGreaterThan(0.8);
    });

    it('should detect Python files', () => {
      const result = languageDetector.detectLanguage(
        'test.py',
        'def hello():\n    print("Hello World")'
      );
      expect(result.language).toBe('python');
      expect(result.confidence).toBeGreaterThan(0.8);
    });

    it('should detect React components', () => {
      const content = `
        import React from 'react';
        export const Component = () => {
          return <div>Hello</div>;
        };
      `;
      const result = languageDetector.detectLanguage('Component.jsx', content);
      expect(result.frameworks).toContain('React');
    });

    it('should detect Vue components', () => {
      const content = `
        <template>
          <div>{{ message }}</div>
        </template>
        <script>
        export default {
          data() {
            return { message: 'Hello' };
          }
        };
        </script>
      `;
      const result = languageDetector.detectLanguage('Component.vue', content);
      expect(result.frameworks).toContain('Vue.js');
    });
  });

  describe('Complexity Analysis', () => {
    it('should calculate complexity for simple functions', () => {
      const content = 'function simple() { return true; }';
      const result = languageDetector.detectLanguage('test.js', content);
      expect(result.complexity).toBeLessThan(5);
    });

    it('should calculate higher complexity for complex functions', () => {
      const content = `
        function complex(x) {
          if (x > 0) {
            for (let i = 0; i < x; i++) {
              if (i % 2 === 0) {
                console.log(i);
              } else {
                console.log('odd');
              }
            }
          } else {
            return null;
          }
          return x;
        }
      `;
      const result = languageDetector.detectLanguage('test.js', content);
      expect(result.complexity).toBeGreaterThan(5);
    });
  });
});

describe('DependencyParser', () => {
  let dependencyParser: DependencyParser;
  let testDir: string;

  beforeAll(async () => {
    testDir = path.join(os.tmpdir(), 'project-inventory-tests', 'dependencies');
    await fs.ensureDir(testDir);
  });

  afterAll(async () => {
    await fs.remove(testDir);
  });

  beforeEach(() => {
    dependencyParser = new DependencyParser();
  });

  describe('NPM Dependencies', () => {
    it('should parse package.json dependencies', async () => {
      const packageJson = {
        name: 'test-project',
        dependencies: {
          'react': '^18.0.0',
          'lodash': '4.17.21'
        },
        devDependencies: {
          'jest': '^29.0.0',
          'typescript': '^4.8.0'
        }
      };

      const packagePath = path.join(testDir, 'package.json');
      await fs.writeJson(packagePath, packageJson);

      const dependencies = await dependencyParser.parsePackageJson(packagePath);
      
      expect(dependencies).toHaveLength(4);
      
      const react = dependencies.find(d => d.name === 'react');
      expect(react).toBeDefined();
      expect(react?.version).toBe('^18.0.0');
      expect(react?.isDev).toBe(false);

      const jest = dependencies.find(d => d.name === 'jest');
      expect(jest).toBeDefined();
      expect(jest?.isDev).toBe(true);
    });

    it('should handle malformed package.json', async () => {
      const packagePath = path.join(testDir, 'malformed-package.json');
      await fs.writeFile(packagePath, '{ invalid json');

      await expect(dependencyParser.parsePackageJson(packagePath))
        .rejects.toThrow();
    });
  });

  describe('Python Dependencies', () => {
    it('should parse requirements.txt', async () => {
      const requirements = `
        requests==2.28.0
        django>=4.0.0
        pytest
        flask==2.1.0  # Comment
      `;

      const requirementsPath = path.join(testDir, 'requirements.txt');
      await fs.writeFile(requirementsPath, requirements);

      const dependencies = await dependencyParser.parseRequirementsTxt(requirementsPath);
      
      expect(dependencies).toHaveLength(4);
      
      const requests = dependencies.find(d => d.name === 'requests');
      expect(requests?.version).toBe('2.28.0');
      
      const django = dependencies.find(d => d.name === 'django');
      expect(django?.version).toBe('>=4.0.0');
    });
  });

  describe('Composer Dependencies', () => {
    it('should parse composer.json', async () => {
      const composerJson = {
        require: {
          'symfony/console': '^5.0',
          'doctrine/orm': '2.8.*'
        },
        'require-dev': {
          'phpunit/phpunit': '^9.0'
        }
      };

      const composerPath = path.join(testDir, 'composer.json');
      await fs.writeJson(composerPath, composerJson);

      const dependencies = await dependencyParser.parseComposerJson(composerPath);
      
      expect(dependencies).toHaveLength(3);
      
      const symfony = dependencies.find(d => d.name === 'symfony/console');
      expect(symfony?.version).toBe('^5.0');
      expect(symfony?.isDev).toBe(false);

      const phpunit = dependencies.find(d => d.name === 'phpunit/phpunit');
      expect(phpunit?.isDev).toBe(true);
    });
  });
});

describe('DocumentationParser', () => {
  let documentationParser: DocumentationParser;
  let testDir: string;

  beforeAll(async () => {
    testDir = path.join(os.tmpdir(), 'project-inventory-tests', 'documentation');
    await fs.ensureDir(testDir);
  });

  afterAll(async () => {
    await fs.remove(testDir);
  });

  beforeEach(() => {
    documentationParser = new DocumentationParser();
  });

  describe('README Parsing', () => {
    it('should parse README.md with sections', async () => {
      const readmeContent = `
# Test Project

This is a test project for documentation parsing.

## Installation

Run npm install to install dependencies.

## Usage

Use the following command:
\`\`\`bash
npm start
\`\`\`

## Contributing

Please read CONTRIBUTING.md for details.
      `;

      const readmePath = path.join(testDir, 'README.md');
      await fs.writeFile(readmePath, readmeContent);

      const files = [{
        fullPath: readmePath,
        relativePath: 'README.md',
        type: FileType.DOCUMENTATION,
        language: 'markdown',
        size: readmeContent.length,
        lastModified: new Date(),
        extractedContent: readmeContent
      }];

      const documentation = await documentationParser.parseDocumentationFiles(files);
      
      expect(documentation).toHaveLength(1);
      expect(documentation[0].type).toBe('readme');
      expect(documentation[0].sections).toHaveLength(3); // Installation, Usage, Contributing
      
      const installationSection = documentation[0].sections.find(s => s.title === 'Installation');
      expect(installationSection).toBeDefined();
      expect(installationSection?.content).toContain('npm install');
    });

    it('should extract metadata from README', async () => {
      const readmeContent = `
# My Project

Author: John Doe
License: MIT
Version: 1.0.0

A simple project description.
      `;

      const readmePath = path.join(testDir, 'README-metadata.md');
      await fs.writeFile(readmePath, readmeContent);

      const files = [{
        fullPath: readmePath,
        relativePath: 'README.md',
        type: FileType.DOCUMENTATION,
        language: 'markdown',
        size: readmeContent.length,
        lastModified: new Date(),
        extractedContent: readmeContent
      }];

      const documentation = await documentationParser.parseDocumentationFiles(files);
      
      expect(documentation[0].metadata?.author).toBe('John Doe');
      expect(documentation[0].metadata?.license).toBe('MIT');
      expect(documentation[0].metadata?.version).toBe('1.0.0');
    });
  });

  describe('Code Documentation', () => {
    it('should extract JSDoc comments', async () => {
      const jsContent = `
        /**
         * Calculates the sum of two numbers
         * @param {number} a - First number
         * @param {number} b - Second number
         * @returns {number} The sum of a and b
         */
        function add(a, b) {
          return a + b;
        }
      `;

      const files = [{
        fullPath: path.join(testDir, 'test.js'),
        relativePath: 'test.js',
        type: FileType.SOURCE_CODE,
        language: 'javascript',
        size: jsContent.length,
        lastModified: new Date(),
        extractedContent: jsContent
      }];

      const documentation = await documentationParser.parseDocumentationFiles(files);
      
      expect(documentation).toHaveLength(1);
      expect(documentation[0].content).toContain('Calculates the sum');
    });

    it('should extract Python docstrings', async () => {
      const pythonContent = `
        def multiply(x, y):
            """
            Multiply two numbers together.
            
            Args:
                x (int): First number
                y (int): Second number
                
            Returns:
                int: The product of x and y
            """
            return x * y
      `;

      const files = [{
        fullPath: path.join(testDir, 'test.py'),
        relativePath: 'test.py',
        type: FileType.SOURCE_CODE,
        language: 'python',
        size: pythonContent.length,
        lastModified: new Date(),
        extractedContent: pythonContent
      }];

      const documentation = await documentationParser.parseDocumentationFiles(files);
      
      expect(documentation).toHaveLength(1);
      expect(documentation[0].content).toContain('Multiply two numbers');
      expect(documentation[0].sections).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ title: 'Args' }),
          expect.objectContaining({ title: 'Returns' })
        ])
      );
    });
  });
});

describe('ConfigurationAnalyzer', () => {
  let configAnalyzer: ConfigurationAnalyzer;
  let testDir: string;

  beforeAll(async () => {
    testDir = path.join(os.tmpdir(), 'project-inventory-tests', 'config');
    await fs.ensureDir(testDir);
  });

  afterAll(async () => {
    await fs.remove(testDir);
  });

  beforeEach(() => {
    configAnalyzer = new ConfigurationAnalyzer();
  });

  describe('JSON Configuration', () => {
    it('should analyze package.json configuration', async () => {
      const packageJson = {
        name: 'test-project',
        version: '1.0.0',
        scripts: {
          start: 'node index.js',
          test: 'jest'
        },
        dependencies: {
          express: '^4.0.0'
        }
      };

      const packagePath = path.join(testDir, 'package.json');
      await fs.writeJson(packagePath, packageJson);

      const files = [{
        fullPath: packagePath,
        relativePath: 'package.json',
        type: FileType.CONFIGURATION,
        language: 'json',
        size: JSON.stringify(packageJson).length,
        lastModified: new Date(),
        extractedContent: JSON.stringify(packageJson, null, 2)
      }];

      const configs = await configAnalyzer.analyzeConfigurationFiles(files);
      
      expect(configs).toHaveLength(1);
      expect(configs[0].type).toBe('package');
      expect(configs[0].format).toBe('json');
      expect(configs[0].settings.name).toBe('test-project');
      expect(configs[0].settings.scripts).toBeDefined();
    });

    it('should detect security issues in configuration', async () => {
      const configWithSecrets = {
        database: {
          password: 'secret123',
          api_key: 'sk-1234567890abcdef'
        }
      };

      const configPath = path.join(testDir, 'config.json');
      await fs.writeJson(configPath, configWithSecrets);

      const files = [{
        fullPath: configPath,
        relativePath: 'config.json',
        type: FileType.CONFIGURATION,
        language: 'json',
        size: JSON.stringify(configWithSecrets).length,
        lastModified: new Date(),
        extractedContent: JSON.stringify(configWithSecrets, null, 2)
      }];

      const configs = await configAnalyzer.analyzeConfigurationFiles(files);
      
      expect(configs[0].securityIssues).toHaveLength(2);
      expect(configs[0].securityIssues[0].type).toBe('hardcoded_secret');
    });
  });

  describe('YAML Configuration', () => {
    it('should analyze YAML configuration files', async () => {
      const yamlContent = `
name: test-project
version: 1.0.0
database:
  host: localhost
  port: 5432
  name: testdb
      `;

      const yamlPath = path.join(testDir, 'config.yml');
      await fs.writeFile(yamlPath, yamlContent);

      const files = [{
        fullPath: yamlPath,
        relativePath: 'config.yml',
        type: FileType.CONFIGURATION,
        language: 'yaml',
        size: yamlContent.length,
        lastModified: new Date(),
        extractedContent: yamlContent
      }];

      const configs = await configAnalyzer.analyzeConfigurationFiles(files);
      
      expect(configs).toHaveLength(1);
      expect(configs[0].format).toBe('yaml');
      expect(configs[0].settings.database).toBeDefined();
      expect(configs[0].settings.database.host).toBe('localhost');
    });
  });

  describe('Environment Files', () => {
    it('should analyze .env files', async () => {
      const envContent = `
NODE_ENV=development
DATABASE_URL=postgresql://localhost:5432/testdb
API_KEY=your-api-key-here
# This is a comment
DEBUG=true
      `;

      const envPath = path.join(testDir, '.env');
      await fs.writeFile(envPath, envContent);

      const files = [{
        fullPath: envPath,
        relativePath: '.env',
        type: FileType.CONFIGURATION,
        language: 'env',
        size: envContent.length,
        lastModified: new Date(),
        extractedContent: envContent
      }];

      const configs = await configAnalyzer.analyzeConfigurationFiles(files);
      
      expect(configs).toHaveLength(1);
      expect(configs[0].type).toBe('environment');
      expect(configs[0].settings.NODE_ENV).toBe('development');
      expect(configs[0].settings.DEBUG).toBe('true');
    });
  });
});

// Integration tests
describe('Scanner Integration', () => {
  let fileScanner: FileScanner;
  let exclusionManager: ExclusionPatternManager;
  let testDir: string;

  beforeAll(async () => {
    testDir = path.join(os.tmpdir(), 'project-inventory-tests', 'integration');
    await fs.ensureDir(testDir);
    await setupComplexProject();
  });

  afterAll(async () => {
    await fs.remove(testDir);
  });

  beforeEach(() => {
    exclusionManager = new ExclusionPatternManager();
    fileScanner = new FileScanner(exclusionManager);
  });

  async function setupComplexProject(): Promise<void> {
    const projectDir = path.join(testDir, 'complex-project');
    
    // Create React + TypeScript project
    await fs.writeJson(path.join(projectDir, 'package.json'), {
      name: 'complex-project',
      dependencies: {
        'react': '^18.0.0',
        'react-dom': '^18.0.0'
      },
      devDependencies: {
        'typescript': '^4.8.0',
        '@types/react': '^18.0.0'
      }
    });

    // Create TypeScript source files
    await fs.ensureDir(path.join(projectDir, 'src', 'components'));
    await fs.writeFile(
      path.join(projectDir, 'src', 'App.tsx'),
      'import React from "react";\nexport const App = () => <div>Hello</div>;'
    );

    // Create configuration files
    await fs.writeJson(path.join(projectDir, 'tsconfig.json'), {
      compilerOptions: {
        target: 'es2015',
        module: 'commonjs'
      }
    });

    // Create documentation
    await fs.writeFile(
      path.join(projectDir, 'README.md'),
      '# Complex Project\n\nA complex React TypeScript project.'
    );
  }

  it('should comprehensively analyze complex project', async () => {
    const projectDir = path.join(testDir, 'complex-project');
    const projects = await fileScanner.scanDirectory(projectDir);
    
    expect(projects).toHaveLength(1);
    
    const project = projects[0];
    expect(project.type).toBe(ProjectType.REACT);
    expect(project.frameworks).toContain('React');
    expect(project.languages).toContain('TypeScript');
    
    // Should have detected dependencies
    expect(project.dependencies?.length).toBeGreaterThan(0);
    
    // Should have analyzed files
    expect(project.files?.length).toBeGreaterThan(0);
    
    // Should have configuration files
    const configFiles = project.files?.filter(f => f.type === FileType.CONFIGURATION);
    expect(configFiles?.length).toBeGreaterThan(0);
    
    // Should have documentation
    const docFiles = project.files?.filter(f => f.type === FileType.DOCUMENTATION);
    expect(docFiles?.length).toBeGreaterThan(0);
  });
});