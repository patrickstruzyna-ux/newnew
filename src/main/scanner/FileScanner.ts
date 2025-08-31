import * as fs from 'fs-extra';
import * as path from 'path';
import * as crypto from 'crypto';
import { EventEmitter } from 'events';
import * as chokidar from 'chokidar';
import * as mime from 'mime-types';
import { 
  ProjectType, 
  ProjectStatus, 
  FileType, 
  ScanProgress, 
  ScanResult, 
  Project,
  ProjectFile
} from '../../types';
import { DatabaseManager } from '../database/DatabaseManager';

export interface ScanOptions {
  directories: string[];
  excludePatterns: string[];
  maxDepth?: number;
  maxFileSize?: number; // in bytes
  followSymlinks?: boolean;
  includeHidden?: boolean;
}

export class FileScanner extends EventEmitter {
  private isScanning = false;
  private shouldStop = false;
  private watchers: chokidar.FSWatcher[] = [];
  private progress: ScanProgress;
  private databaseManager: DatabaseManager;

  constructor(databaseManager: DatabaseManager) {
    super();
    this.databaseManager = databaseManager;
    this.progress = this.createInitialProgress();
  }

  /**
   * Start scanning directories
   */
  async startScan(directories: string[], excludePatterns: string[] = []): Promise<ScanResult> {
    if (this.isScanning) {
      throw new Error('Scan already in progress');
    }

    this.isScanning = true;
    this.shouldStop = false;
    this.progress = this.createInitialProgress();

    const options: ScanOptions = {
      directories,
      excludePatterns: [
        ...excludePatterns,
        // Default exclusions
        'node_modules',
        '.git',
        '.svn',
        '.hg',
        '.DS_Store',
        'Thumbs.db',
        '*.log',
        '*.tmp',
        '.vscode',
        '.idea',
        'dist',
        'build',
        'target'
      ],
      maxDepth: 10,
      maxFileSize: 50 * 1024 * 1024, // 50MB
      followSymlinks: false,
      includeHidden: false
    };

    try {
      const result = await this.performScan(options);
      this.emit('scanComplete', result);
      return result;
    } catch (error) {
      this.emit('scanError', error);
      throw error;
    } finally {
      this.isScanning = false;
      this.shouldStop = false;
    }
  }

  /**
   * Stop the current scan
   */
  async stopScan(): Promise<void> {
    if (this.isScanning) {
      this.shouldStop = true;
      this.emit('scanStopped');
    }
  }

  /**
   * Get current scan status
   */
  getStatus(): { isScanning: boolean; progress: ScanProgress } {
    return {
      isScanning: this.isScanning,
      progress: { ...this.progress }
    };
  }

  /**
   * Start watching directories for changes
   */
  async startWatching(directories: string[], excludePatterns: string[] = []): Promise<void> {
    // Stop existing watchers
    await this.stopWatching();

    for (const directory of directories) {
      if (await fs.pathExists(directory)) {
        const watcher = chokidar.watch(directory, {
          ignored: this.createIgnoreFunction(excludePatterns),
          persistent: true,
          ignoreInitial: true,
          followSymlinks: false,
          depth: 10
        });

        watcher
          .on('add', (filePath) => this.handleFileAdded(filePath))
          .on('change', (filePath) => this.handleFileChanged(filePath))
          .on('unlink', (filePath) => this.handleFileDeleted(filePath))
          .on('addDir', (dirPath) => this.handleDirectoryAdded(dirPath))
          .on('unlinkDir', (dirPath) => this.handleDirectoryDeleted(dirPath))
          .on('error', (error) => this.emit('watchError', error));

        this.watchers.push(watcher);
      }
    }

    this.emit('watchStarted', directories);
  }

  /**
   * Stop watching directories
   */
  async stopWatching(): Promise<void> {
    for (const watcher of this.watchers) {
      await watcher.close();
    }
    this.watchers = [];
    this.emit('watchStopped');
  }

  /**
   * Perform the actual scanning
   */
  private async performScan(options: ScanOptions): Promise<ScanResult> {
    const startTime = Date.now();
    const result: ScanResult = {
      projectsFound: 0,
      filesProcessed: 0,
      totalSize: 0,
      duration: 0,
      errors: [],
      warnings: []
    };

    try {
      for (const directory of options.directories) {
        if (this.shouldStop) break;

        this.progress.currentPath = directory;
        this.emit('scanProgress', { ...this.progress });

        if (await fs.pathExists(directory)) {
          await this.scanDirectory(directory, options, result, 0);
        } else {
          result.warnings.push(`Directory does not exist: ${directory}`);
        }
      }

      result.duration = Date.now() - startTime;
      this.progress.estimatedTimeRemaining = 0;
      this.emit('scanProgress', { ...this.progress });

      return result;
    } catch (error) {
      result.errors.push(error.message || 'Unknown error');
      result.duration = Date.now() - startTime;
      throw error;
    }
  }

  /**
   * Scan a single directory recursively
   */
  private async scanDirectory(
    dirPath: string, 
    options: ScanOptions, 
    result: ScanResult, 
    depth: number
  ): Promise<void> {
    if (this.shouldStop || (options.maxDepth && depth > options.maxDepth)) {
      return;
    }

    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      
      // Check if this is a project directory
      const projectInfo = await this.detectProject(dirPath, entries);
      if (projectInfo) {
        await this.processProject(projectInfo, options, result);
        result.projectsFound++;
        this.progress.foundProjects++;
      }

      // Process subdirectories
      for (const entry of entries) {
        if (this.shouldStop) break;

        const fullPath = path.join(dirPath, entry.name);
        
        if (this.shouldExclude(fullPath, options.excludePatterns)) {
          continue;
        }

        if (entry.isDirectory()) {
          if (options.includeHidden || !entry.name.startsWith('.')) {
            await this.scanDirectory(fullPath, options, result, depth + 1);
          }
        } else if (entry.isFile()) {
          await this.processFile(fullPath, options, result);
        }
      }
    } catch (error) {
      result.errors.push(`Error scanning ${dirPath}: ${error.message}`);
    }
  }

  /**
   * Detect if a directory is a project
   */
  private async detectProject(dirPath: string, entries: fs.Dirent[]): Promise<Partial<Project> | null> {
    const fileNames = entries.filter(e => e.isFile()).map(e => e.name);
    const dirNames = entries.filter(e => e.isDirectory()).map(e => e.name);

    // Project indicators
    const indicators: { files: string[]; type: ProjectType; weight: number }[] = [
      { files: ['package.json'], type: ProjectType.NODE, weight: 10 },
      { files: ['package.json', 'src', 'public'], type: ProjectType.REACT, weight: 15 },
      { files: ['angular.json'], type: ProjectType.ANGULAR, weight: 15 },
      { files: ['vue.config.js', 'package.json'], type: ProjectType.VUE, weight: 15 },
      { files: ['requirements.txt'], type: ProjectType.PYTHON, weight: 10 },
      { files: ['setup.py'], type: ProjectType.PYTHON, weight: 8 },
      { files: ['Pipfile'], type: ProjectType.PYTHON, weight: 8 },
      { files: ['pom.xml'], type: ProjectType.JAVA, weight: 10 },
      { files: ['build.gradle'], type: ProjectType.JAVA, weight: 10 },
      { files: ['*.csproj'], type: ProjectType.CSHARP, weight: 10 },
      { files: ['Cargo.toml'], type: ProjectType.RUST, weight: 10 },
      { files: ['go.mod'], type: ProjectType.GO, weight: 10 },
      { files: ['composer.json'], type: ProjectType.PHP, weight: 10 },
      { files: ['Gemfile'], type: ProjectType.RUBY, weight: 10 },
      { files: ['CMakeLists.txt'], type: ProjectType.CPP, weight: 8 },
      { files: ['Makefile'], type: ProjectType.CPP, weight: 5 },
      { files: ['index.html', 'css', 'js'], type: ProjectType.WEB, weight: 6 }
    ];

    let bestMatch: { type: ProjectType; weight: number } | null = null;

    for (const indicator of indicators) {
      let weight = 0;
      let matches = 0;

      for (const pattern of indicator.files) {
        if (pattern.includes('*')) {
          // Wildcard matching
          const regex = new RegExp(pattern.replace('*', '.*'));
          if (fileNames.some(f => regex.test(f))) {
            matches++;
            weight += indicator.weight / indicator.files.length;
          }
        } else {
          // Exact file match
          if (fileNames.includes(pattern)) {
            matches++;
            weight += indicator.weight / indicator.files.length;
          }
          // Directory match
          else if (dirNames.includes(pattern)) {
            matches++;
            weight += (indicator.weight / indicator.files.length) * 0.5;
          }
        }
      }

      if (matches > 0 && (!bestMatch || weight > bestMatch.weight)) {
        bestMatch = { type: indicator.type, weight };
      }
    }

    // Check for Git repository
    const isGitRepo = dirNames.includes('.git');

    if (bestMatch || isGitRepo) {
      const stats = await fs.stat(dirPath);
      const projectName = path.basename(dirPath);
      
      return {
        name: projectName,
        path: dirPath,
        type: bestMatch?.type || ProjectType.OTHER,
        status: ProjectStatus.ACTIVE,
        lastModified: stats.mtime,
        lastScanned: new Date(),
        fileCount: 0,
        totalSize: 0,
        technologies: [],
        dependencies: [],
        metadata: {},
        repository: isGitRepo ? {
          type: 'git',
          isDirty: false
        } : undefined
      };
    }

    return null;
  }

  /**
   * Process a detected project
   */
  private async processProject(
    projectInfo: Partial<Project>, 
    options: ScanOptions, 
    result: ScanResult
  ): Promise<void> {
    try {
      // Check if project already exists
      const existingProjects = await this.databaseManager.searchProjects({
        text: '',
        filters: [{ field: 'path', operator: 'equals', value: projectInfo.path }]
      });

      let projectId: string;

      if (existingProjects.items.length > 0) {
        // Update existing project
        projectId = existingProjects.items[0].id;
        await this.databaseManager.updateProject(projectId, {
          lastScanned: new Date(),
          ...projectInfo
        });
      } else {
        // Create new project
        projectId = await this.databaseManager.createProject(projectInfo as Omit<Project, 'id'>);
      }

      // Scan project files
      await this.scanProjectFiles(projectId, projectInfo.path!, options, result);

      // Analyze project for technologies and dependencies
      await this.analyzeProject(projectId, projectInfo.path!);

    } catch (error) {
      result.errors.push(`Error processing project ${projectInfo.path}: ${error.message}`);
    }
  }

  /**
   * Scan files within a project
   */
  private async scanProjectFiles(
    projectId: string, 
    projectPath: string, 
    options: ScanOptions, 
    result: ScanResult
  ): Promise<void> {
    const files: ProjectFile[] = [];
    let totalSize = 0;

    const scanFiles = async (dirPath: string, depth: number = 0): Promise<void> => {
      if (depth > 5) return; // Limit depth for performance

      try {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });

        for (const entry of entries) {
          if (this.shouldStop) break;

          const fullPath = path.join(dirPath, entry.name);
          const relativePath = path.relative(projectPath, fullPath);

          if (this.shouldExclude(fullPath, options.excludePatterns)) {
            continue;
          }

          const stats = await fs.stat(fullPath);
          
          if (entry.isFile()) {
            if (stats.size <= (options.maxFileSize || Infinity)) {
              const file: ProjectFile = {
                id: '', // Will be set when saving
                projectId,
                relativePath,
                fullPath,
                type: this.detectFileType(fullPath),
                language: this.detectLanguage(fullPath),
                size: stats.size,
                lastModified: stats.mtime,
                contentHash: await this.calculateFileHash(fullPath),
                isDirectory: false,
                isExecutable: (stats.mode & 0o111) !== 0,
                permissions: stats.mode.toString(8)
              };

              files.push(file);
              totalSize += stats.size;
              result.filesProcessed++;
              this.progress.processedFiles++;
            }
          } else if (entry.isDirectory()) {
            const file: ProjectFile = {
              id: '',
              projectId,
              relativePath,
              fullPath,
              type: FileType.OTHER,
              size: 0,
              lastModified: stats.mtime,
              contentHash: '',
              isDirectory: true,
              isExecutable: false,
              permissions: stats.mode.toString(8)
            };

            files.push(file);
            await scanFiles(fullPath, depth + 1);
          }

          this.progress.currentPath = fullPath;
          this.emit('scanProgress', { ...this.progress });
        }
      } catch (error) {
        result.errors.push(`Error scanning files in ${dirPath}: ${error.message}`);
      }
    };

    await scanFiles(projectPath);

    // Save files to database
    for (const file of files) {
      try {
        await this.databaseManager.addFile(file);
      } catch (error) {
        result.errors.push(`Error saving file ${file.relativePath}: ${error.message}`);
      }
    }

    // Update project statistics
    await this.databaseManager.updateProject(projectId, {
      fileCount: files.length,
      totalSize
    });

    result.totalSize += totalSize;
  }

  /**
   * Analyze project for technologies and dependencies
   */
  private async analyzeProject(projectId: string, projectPath: string): Promise<void> {
    try {
      // Analyze package.json for Node.js projects
      const packageJsonPath = path.join(projectPath, 'package.json');
      if (await fs.pathExists(packageJsonPath)) {
        await this.analyzePackageJson(projectId, packageJsonPath);
      }

      // Analyze requirements.txt for Python projects
      const requirementsPath = path.join(projectPath, 'requirements.txt');
      if (await fs.pathExists(requirementsPath)) {
        await this.analyzeRequirementsTxt(projectId, requirementsPath);
      }

      // TODO: Add more analyzers for other project types
    } catch (error) {
      console.error(`Error analyzing project ${projectPath}:`, error);
    }
  }

  /**
   * Analyze package.json file
   */
  private async analyzePackageJson(projectId: string, filePath: string): Promise<void> {
    try {
      const packageJson = await fs.readJson(filePath);
      
      // Extract dependencies
      const dependencies = [
        ...(packageJson.dependencies ? Object.entries(packageJson.dependencies) : []),
        ...(packageJson.devDependencies ? Object.entries(packageJson.devDependencies) : [])
      ];

      for (const [name, version] of dependencies) {
        await this.databaseManager.run(`
          INSERT OR REPLACE INTO dependencies (
            id, project_id, name, version, type, is_dev, source
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
          this.generateId(),
          projectId,
          name,
          version as string,
          'production',
          packageJson.devDependencies && packageJson.devDependencies[name] ? 1 : 0,
          'package.json'
        ]);
      }

      // Update project metadata
      if (packageJson.description) {
        await this.databaseManager.updateProject(projectId, {
          description: packageJson.description,
          version: packageJson.version
        });
      }
    } catch (error) {
      console.error(`Error analyzing package.json at ${filePath}:`, error);
    }
  }

  /**
   * Analyze requirements.txt file
   */
  private async analyzeRequirementsTxt(projectId: string, filePath: string): Promise<void> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const lines = content.split('\n')
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'));

      for (const line of lines) {
        const match = line.match(/^([a-zA-Z0-9\-_.]+)([>=<~!]+)?(.+)?$/);
        if (match) {
          const [, name, operator, version] = match;
          
          await this.databaseManager.run(`
            INSERT OR REPLACE INTO dependencies (
              id, project_id, name, version, type, is_dev, source
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
          `, [
            this.generateId(),
            projectId,
            name,
            version || 'latest',
            'production',
            0,
            'requirements.txt'
          ]);
        }
      }
    } catch (error) {
      console.error(`Error analyzing requirements.txt at ${filePath}:`, error);
    }
  }

  // File watching event handlers

  private async handleFileAdded(filePath: string): Promise<void> {
    this.emit('fileAdded', filePath);
    // TODO: Process new file and update database
  }

  private async handleFileChanged(filePath: string): Promise<void> {
    this.emit('fileChanged', filePath);
    // TODO: Update file in database
  }

  private async handleFileDeleted(filePath: string): Promise<void> {
    this.emit('fileDeleted', filePath);
    // TODO: Remove file from database
  }

  private async handleDirectoryAdded(dirPath: string): Promise<void> {
    this.emit('directoryAdded', dirPath);
    // TODO: Check if new project and scan if needed
  }

  private async handleDirectoryDeleted(dirPath: string): Promise<void> {
    this.emit('directoryDeleted', dirPath);
    // TODO: Remove project/directory from database
  }

  // Utility methods

  private shouldExclude(filePath: string, excludePatterns: string[]): boolean {
    const fileName = path.basename(filePath);
    const relativePath = filePath;

    return excludePatterns.some(pattern => {
      if (pattern.includes('*')) {
        const regex = new RegExp(pattern.replace(/\*/g, '.*'));
        return regex.test(fileName) || regex.test(relativePath);
      }
      return fileName === pattern || relativePath.includes(pattern);
    });
  }

  private createIgnoreFunction(excludePatterns: string[]) {
    return (filePath: string) => {
      return this.shouldExclude(filePath, excludePatterns);
    };
  }

  private detectFileType(filePath: string): FileType {
    const ext = path.extname(filePath).toLowerCase();
    const fileName = path.basename(filePath).toLowerCase();

    // Configuration files
    if (['.json', '.yaml', '.yml', '.xml', '.ini', '.toml', '.env'].includes(ext) ||
        ['dockerfile', 'makefile', 'jenkinsfile'].includes(fileName)) {
      return FileType.CONFIGURATION;
    }

    // Documentation
    if (['.md', '.txt', '.rst', '.adoc'].includes(ext) ||
        fileName.startsWith('readme') || fileName.startsWith('changelog')) {
      return FileType.DOCUMENTATION;
    }

    // Source code
    if (['.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.c', '.cpp', '.cs', '.go', '.rs', '.php', '.rb'].includes(ext)) {
      return FileType.SOURCE_CODE;
    }

    // Test files
    if (filePath.includes('/test/') || filePath.includes('/tests/') || 
        fileName.includes('.test.') || fileName.includes('.spec.')) {
      return FileType.TEST;
    }

    // Build files
    if (filePath.includes('/dist/') || filePath.includes('/build/') ||
        ['.min.js', '.min.css'].some(suffix => fileName.endsWith(suffix))) {
      return FileType.BUILD;
    }

    // Assets
    if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.css', '.scss', '.sass', '.less'].includes(ext)) {
      return FileType.ASSET;
    }

    return FileType.OTHER;
  }

  private detectLanguage(filePath: string): string | undefined {
    const ext = path.extname(filePath).toLowerCase();
    
    const languageMap: Record<string, string> = {
      '.js': 'javascript',
      '.jsx': 'javascript',
      '.ts': 'typescript',
      '.tsx': 'typescript',
      '.py': 'python',
      '.java': 'java',
      '.c': 'c',
      '.cpp': 'cpp',
      '.cxx': 'cpp',
      '.cc': 'cpp',
      '.cs': 'csharp',
      '.go': 'go',
      '.rs': 'rust',
      '.php': 'php',
      '.rb': 'ruby',
      '.html': 'html',
      '.css': 'css',
      '.scss': 'scss',
      '.sass': 'sass',
      '.json': 'json',
      '.xml': 'xml',
      '.yaml': 'yaml',
      '.yml': 'yaml',
      '.sql': 'sql',
      '.sh': 'bash',
      '.ps1': 'powershell'
    };

    return languageMap[ext];
  }

  private async calculateFileHash(filePath: string): Promise<string> {
    try {
      const stats = await fs.stat(filePath);
      if (stats.size > 1024 * 1024) { // Skip files larger than 1MB
        return '';
      }

      const content = await fs.readFile(filePath);
      return crypto.createHash('md5').update(content).digest('hex');
    } catch {
      return '';
    }
  }

  private createInitialProgress(): ScanProgress {
    return {
      currentPath: '',
      totalFiles: 0,
      processedFiles: 0,
      foundProjects: 0,
      errors: [],
      startTime: new Date()
    };
  }

  private generateId(): string {
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  }
}