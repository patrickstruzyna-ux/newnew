import { Project, ProjectType, ProjectFile, Dependency, VoiceInteraction, ApplicationStatus } from '../../types';
import * as path from 'path';
import type {
  Project,
  ProjectFile,
  Dependency,
  VoiceInteraction
} from '../../types';
import {
  ProjectType,
  ProjectStatus,
  FileType,
  DependencyType,
  CommandIntent,
  EntityType
} from '../../types';

// Local interface for test data
interface ApplicationStatus {
  status: string;
  uptime: number;
  statistics: {
    totalProjects: number;
    totalFiles: number;
    totalDependencies: number;
    voiceInteractions: number;
    lastScanTime: Date;
    scanDuration: number;
    errorCount: number;
    memoryUsage: {
      heapUsed: number;
      heapTotal: number;
      external: number;
    };
  };
}

/**
 * Mock Data Factory for comprehensive testing
 * Generates realistic test data for all application components
 */
export class MockDataFactory {
  private static projectIdCounter = 1;
  private static fileIdCounter = 1;
  private static voiceIdCounter = 1;

  /**
   * Generate mock projects with realistic data
   */
  static generateProjects(count: number = 10): Project[] {
    const projects: Project[] = [];
    const projectTemplates = this.getProjectTemplates();

    for (let i = 0; i < count; i++) {
      const template = projectTemplates[i % projectTemplates.length];
      const project = this.createProjectFromTemplate(template, i);
      projects.push(project);
    }

    return projects;
  }

  /**
   * Generate mock project files
   */
  static generateProjectFiles(projectId: string, count: number = 20): ProjectFile[] {
    const files: ProjectFile[] = [];
    const fileTemplates = this.getFileTemplates();

    for (let i = 0; i < count; i++) {
      const template = fileTemplates[i % fileTemplates.length];
      const file = this.createFileFromTemplate(template, projectId, i);
      files.push(file);
    }

    return files;
  }

  /**
   * Generate mock dependencies
   */
  static generateDependencies(projectType: ProjectType, count: number = 15): Dependency[] {
    const dependencies: Dependency[] = [];
    const depTemplates = this.getDependencyTemplates(projectType);

    for (let i = 0; i < count; i++) {
      const template = depTemplates[i % depTemplates.length];
      const dependency = this.createDependencyFromTemplate(template);
      dependencies.push(dependency);
    }

    return dependencies;
  }

  /**
   * Generate mock voice interactions
   */
  static generateVoiceInteractions(count: number = 50): VoiceInteraction[] {
    const interactions: VoiceInteraction[] = [];
    const commandTemplates = this.getVoiceCommandTemplates();

    for (let i = 0; i < count; i++) {
      const template = commandTemplates[i % commandTemplates.length];
      const interaction = this.createVoiceInteractionFromTemplate(template, i);
      interactions.push(interaction);
    }

    return interactions;
  }

  /**
   * Generate mock application status
   */
  static generateApplicationStatus(): ApplicationStatus {
    return {
      status: 'running',
      uptime: Math.floor(Math.random() * 86400000), // Up to 24 hours
      statistics: {
        totalProjects: Math.floor(Math.random() * 100) + 10,
        totalFiles: Math.floor(Math.random() * 10000) + 1000,
        totalDependencies: Math.floor(Math.random() * 500) + 50,
        voiceInteractions: Math.floor(Math.random() * 200) + 20,
        lastScanTime: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000), // Within last week
        scanDuration: Math.floor(Math.random() * 300000) + 10000, // 10s to 5min
        errorCount: Math.floor(Math.random() * 5),
        memoryUsage: {
          heapUsed: Math.floor(Math.random() * 100) + 50, // MB
          heapTotal: Math.floor(Math.random() * 50) + 100, // MB
          external: Math.floor(Math.random() * 20) + 10 // MB
        }
      }
    };
  }

  // Private helper methods

  private static getProjectTemplates() {
    return [
      {
        namePrefix: 'E-commerce',
        type: ProjectType.REACT,
        description: 'Modern e-commerce platform with React and TypeScript',
        technologies: ['React', 'TypeScript', 'Redux', 'Material-UI', 'Webpack'],
        tags: ['frontend', 'ecommerce', 'typescript', 'responsive']
      },
      {
        namePrefix: 'Task Manager',
        type: ProjectType.VUE,
        description: 'Vue.js task management application with Vuex',
        technologies: ['Vue.js', 'Vuex', 'TypeScript', 'Vuetify', 'Vite'],
        tags: ['frontend', 'productivity', 'vue', 'spa']
      },
      {
        namePrefix: 'Blog Platform',
        type: ProjectType.NODE,
        description: 'Full-stack blog platform with Express and MongoDB',
        technologies: ['Node.js', 'Express', 'MongoDB', 'Mongoose', 'JWT'],
        tags: ['backend', 'fullstack', 'blog', 'api']
      },
      {
        namePrefix: 'Data Analytics',
        type: ProjectType.PYTHON,
        description: 'Data analysis and visualization with Python',
        technologies: ['Python', 'Pandas', 'NumPy', 'Matplotlib', 'Jupyter'],
        tags: ['data-science', 'analytics', 'python', 'visualization']
      },
      {
        namePrefix: 'Mobile App Backend',
        type: ProjectType.NODE,
        description: 'RESTful API backend for mobile applications',
        technologies: ['Node.js', 'Express', 'PostgreSQL', 'Sequelize', 'Socket.io'],
        tags: ['backend', 'mobile', 'api', 'real-time']
      },
      {
        namePrefix: 'Machine Learning',
        type: ProjectType.PYTHON,
        description: 'ML model training and deployment pipeline',
        technologies: ['Python', 'TensorFlow', 'Scikit-learn', 'FastAPI', 'Docker'],
        tags: ['machine-learning', 'ai', 'python', 'deployment']
      },
      {
        namePrefix: 'Social Media Dashboard',
        type: ProjectType.REACT,
        description: 'Social media analytics dashboard',
        technologies: ['React', 'Next.js', 'Chart.js', 'Tailwind CSS', 'TypeScript'],
        tags: ['frontend', 'dashboard', 'analytics', 'nextjs']
      },
      {
        namePrefix: 'Game Engine',
        type: ProjectType.OTHER,
        description: 'Custom 2D game engine built with C++',
        technologies: ['C++', 'OpenGL', 'SDL2', 'CMake'],
        tags: ['game-development', 'engine', 'cpp', 'graphics']
      },
      {
        namePrefix: 'Weather Service',
        type: ProjectType.PYTHON,
        description: 'Weather data collection and forecasting service',
        technologies: ['Python', 'Flask', 'Redis', 'Celery', 'SQLAlchemy'],
        tags: ['backend', 'weather', 'api', 'microservice']
      },
      {
        namePrefix: 'Portfolio Website',
        type: ProjectType.VUE,
        description: 'Personal portfolio website with animations',
        technologies: ['Vue.js', 'Nuxt.js', 'GSAP', 'SCSS', 'Netlify'],
        tags: ['frontend', 'portfolio', 'animation', 'static']
      }
    ];
  }

  private static getFileTemplates() {
    return [
      { name: 'package.json', extension: '.json', size: 2048, language: 'json' },
      { name: 'README.md', extension: '.md', size: 4096, language: 'markdown' },
      { name: 'App.tsx', extension: '.tsx', size: 8192, language: 'typescript' },
      { name: 'index.html', extension: '.html', size: 1024, language: 'html' },
      { name: 'main.py', extension: '.py', size: 6144, language: 'python' },
      { name: 'server.js', extension: '.js', size: 5120, language: 'javascript' },
      { name: 'styles.css', extension: '.css', size: 3072, language: 'css' },
      { name: 'config.json', extension: '.json', size: 1536, language: 'json' },
      { name: 'test.spec.ts', extension: '.ts', size: 4096, language: 'typescript' },
      { name: 'webpack.config.js', extension: '.js', size: 2560, language: 'javascript' },
      { name: 'requirements.txt', extension: '.txt', size: 512, language: 'text' },
      { name: 'Dockerfile', extension: '', size: 1024, language: 'dockerfile' },
      { name: 'docker-compose.yml', extension: '.yml', size: 2048, language: 'yaml' },
      { name: 'tsconfig.json', extension: '.json', size: 1024, language: 'json' },
      { name: 'eslint.config.js', extension: '.js', size: 1536, language: 'javascript' }
    ];
  }

  private static getDependencyTemplates(projectType: ProjectType) {
    const common = [
      { name: 'lodash', version: '4.17.21', isDev: false, type: 'npm' },
      { name: 'axios', version: '1.6.0', isDev: false, type: 'npm' },
      { name: 'dotenv', version: '16.3.1', isDev: false, type: 'npm' }
    ];

    switch (projectType) {
      case ProjectType.REACT:
        return [
          ...common,
          { name: 'react', version: '18.2.0', isDev: false, type: 'npm' },
          { name: 'react-dom', version: '18.2.0', isDev: false, type: 'npm' },
          { name: 'typescript', version: '5.2.2', isDev: true, type: 'npm' },
          { name: '@types/react', version: '18.2.37', isDev: true, type: 'npm' },
          { name: 'vite', version: '4.5.0', isDev: true, type: 'npm' },
          { name: 'eslint', version: '8.54.0', isDev: true, type: 'npm' }
        ];

      case ProjectType.VUE:
        return [
          ...common,
          { name: 'vue', version: '3.3.8', isDev: false, type: 'npm' },
          { name: 'vue-router', version: '4.2.5', isDev: false, type: 'npm' },
          { name: 'vuex', version: '4.1.0', isDev: false, type: 'npm' },
          { name: '@vue/cli-service', version: '5.0.8', isDev: true, type: 'npm' },
          { name: 'typescript', version: '5.2.2', isDev: true, type: 'npm' }
        ];

      case ProjectType.NODE:
        return [
          ...common,
          { name: 'express', version: '4.18.2', isDev: false, type: 'npm' },
          { name: 'mongoose', version: '7.6.3', isDev: false, type: 'npm' },
          { name: 'cors', version: '2.8.5', isDev: false, type: 'npm' },
          { name: 'helmet', version: '7.1.0', isDev: false, type: 'npm' },
          { name: 'nodemon', version: '3.0.1', isDev: true, type: 'npm' },
          { name: 'jest', version: '29.7.0', isDev: true, type: 'npm' }
        ];

      case ProjectType.PYTHON:
        return [
          { name: 'flask', version: '2.3.3', isDev: false, type: 'pip' },
          { name: 'pandas', version: '2.1.3', isDev: false, type: 'pip' },
          { name: 'numpy', version: '1.25.2', isDev: false, type: 'pip' },
          { name: 'requests', version: '2.31.0', isDev: false, type: 'pip' },
          { name: 'python-dotenv', version: '1.0.0', isDev: false, type: 'pip' },
          { name: 'pytest', version: '7.4.3', isDev: true, type: 'pip' },
          { name: 'black', version: '23.10.1', isDev: true, type: 'pip' }
        ];

      default:
        return common;
    }
  }

  private static getVoiceCommandTemplates() {
    return [
      {
        transcript: 'list all projects',
        intent: 'list_projects',
        confidence: 0.95,
        success: true,
        response: 'Found 12 projects in your inventory'
      },
      {
        transcript: 'open React project',
        intent: 'open_project',
        confidence: 0.88,
        success: true,
        response: 'Opened E-commerce Frontend project'
      },
      {
        transcript: 'analyze Python project',
        intent: 'analyze_project',
        confidence: 0.85,
        success: true,
        response: 'Analysis complete: 45 files, 12 dependencies, good health score'
      },
      {
        transcript: 'show me Node projects',
        intent: 'list_projects',
        confidence: 0.82,
        success: true,
        response: 'Found 3 Node.js projects'
      },
      {
        transcript: 'find TypeScript files',
        intent: 'find_files',
        confidence: 0.78,
        success: true,
        response: 'Found 23 TypeScript files across 4 projects'
      },
      {
        transcript: 'scan all directories',
        intent: 'scan_projects',
        confidence: 0.91,
        success: true,
        response: 'Scanning completed: 15 projects found, 2 new, 1 updated'
      },
      {
        transcript: 'show project statistics',
        intent: 'show_statistics',
        confidence: 0.89,
        success: true,
        response: 'Statistics: 15 projects, 1,245 files, 180 dependencies'
      },
      {
        transcript: 'open dashboard',
        intent: 'navigate',
        confidence: 0.93,
        success: true,
        response: 'Navigated to main dashboard'
      },
      {
        transcript: 'help with voice commands',
        intent: 'help',
        confidence: 0.87,
        success: true,
        response: 'Here are the available voice commands...'
      },
      {
        transcript: 'refresh project list',
        intent: 'refresh',
        confidence: 0.84,
        success: true,
        response: 'Project list refreshed successfully'
      }
    ];
  }

  private static createProjectFromTemplate(template: any, index: number): Project {
    const id = `proj_${this.projectIdCounter++}`;
    const baseDir = process.platform === 'win32' ? 'C:\\TestProjects' : '/test-projects';
    
    return {
      id,
      name: `${template.namePrefix} ${index + 1}`,
      type: template.type,
      path: path.join(baseDir, `${template.namePrefix.toLowerCase().replace(/\s+/g, '-')}-${index + 1}`),
      description: template.description,
      // tags: template.tags, // Remove non-existent property
      lastModified: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000), // Within last 30 days
      fileCount: Math.floor(Math.random() * 500) + 50,
      dependencies: this.generateDependencies(template.type, Math.floor(Math.random() * 20) + 5),
      technologies: template.technologies,
      // gitRepository: Math.random() > 0.3 ? `https://github.com/testuser/${template.namePrefix.toLowerCase().replace(/\s+/g, '-')}-${index + 1}` : undefined,
      repository: Math.random() > 0.3 ? {
        type: 'git' as const,
        url: `https://github.com/testuser/${template.namePrefix.toLowerCase().replace(/\s+/g, '-')}-${index + 1}`
      } : undefined,
      status: template.isActive ? ProjectStatus.ACTIVE : ProjectStatus.INACTIVE,
      totalSize: (Math.floor(Math.random() * 100) + 10) * 1024 * 1024, // MB to bytes
      lastScanned: new Date(),
      metadata: {}
    };
  }

  private static createFileFromTemplate(template: any, projectId: string, index: number): ProjectFile {
    const id = `file_${this.fileIdCounter++}`;
    const baseName = index === 0 ? template.name : `${template.name.split('.')[0]}_${index}${template.extension}`;
    
    return {
      id,
      projectId,
      relativePath: baseName,
      fullPath: `/project/src/${baseName}`,
      type: this.getFileTypeForExtension(template.extension),
      language: template.language,
      size: template.size + Math.floor(Math.random() * template.size * 0.5),
      lastModified: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
      contentHash: this.generateChecksum(),
      isDirectory: false,
      isExecutable: false
    };
  }

  private static createDependencyFromTemplate(template: any): Dependency {
    return {
      name: template.name,
      version: template.version,
      type: template.type as DependencyType,
      isDev: template.isDev,
      isOutdated: Math.random() > 0.7,
      latestVersion: template.isDev && Math.random() > 0.8 ? this.incrementVersion(template.version) : undefined,
      description: `${template.name} package for development`,
      license: Math.random() > 0.5 ? 'MIT' : 'Apache-2.0'
      // homepage: `https://npmjs.com/package/${template.name}`, // Removed - not in interface
      // vulnerabilities: Math.random() > 0.9 ? ['CVE-2023-' + Math.floor(Math.random() * 10000)] : [] // Removed - not in interface
    };
  }

  private static createVoiceInteractionFromTemplate(template: any, index: number): VoiceInteraction {
    const id = `voice_${this.voiceIdCounter++}`;
    
    return {
      id,
      timestamp: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
      transcript: template.transcript,
      intent: template.intent as CommandIntent,
      entities: this.generateEntitiesForIntent(template.intent),
      matchedProjects: [], // Would be populated with actual projects
      confidence: template.confidence + (Math.random() - 0.5) * 0.1,
      response: template.response,
      actionTaken: template.intent,
      duration: Math.floor(Math.random() * 2000) + 100,
      success: template.success && Math.random() > 0.1
    };
  }

  private static generateEntitiesForIntent(intent: string): any[] {
    const entityTemplates: Record<string, any[]> = {
      list_projects: [
        { type: 'project_filter', value: 'all' },
        { type: 'sort_order', value: 'recent' }
      ],
      open_project: [
        { type: 'technology', value: 'React' },
        { type: 'action', value: 'open' }
      ],
      analyze_project: [
        { type: 'technology', value: 'Python' },
        { type: 'analysis_type', value: 'full' }
      ],
      find_files: [
        { type: 'file_type', value: 'TypeScript' },
        { type: 'search_scope', value: 'all_projects' }
      ]
    };

    return entityTemplates[intent] || [];
  }

  private static getFileTypeForExtension(extension: string): FileType {
    const typeMap: Record<string, FileType> = {
      '.js': FileType.SOURCE_CODE,
      '.ts': FileType.SOURCE_CODE,
      '.tsx': FileType.SOURCE_CODE,
      '.json': FileType.CONFIGURATION,
      '.html': FileType.SOURCE_CODE,
      '.css': FileType.SOURCE_CODE,
      '.py': FileType.SOURCE_CODE,
      '.md': FileType.DOCUMENTATION,
      '.txt': FileType.DOCUMENTATION,
      '.yml': FileType.CONFIGURATION,
      '.yaml': FileType.CONFIGURATION,
      '': FileType.OTHER
    };

    return typeMap[extension] || FileType.OTHER;
  }

  private static getMimeTypeForExtension(extension: string): string {
    const mimeMap: Record<string, string> = {
      '.js': 'application/javascript',
      '.ts': 'application/typescript',
      '.tsx': 'application/typescript',
      '.json': 'application/json',
      '.html': 'text/html',
      '.css': 'text/css',
      '.py': 'text/x-python',
      '.md': 'text/markdown',
      '.txt': 'text/plain',
      '.yml': 'application/yaml',
      '.yaml': 'application/yaml',
      '': 'application/octet-stream'
    };

    return mimeMap[extension] || 'application/octet-stream';
  }

  private static generateChecksum(): string {
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  }

  private static incrementVersion(version: string): string {
    const parts = version.split('.');
    const patch = parseInt(parts[2] || '0') + 1;
    return `${parts[0]}.${parts[1]}.${patch}`;
  }

  /**
   * Generate complete test dataset
   */
  static generateCompleteTestDataset(): {
    projects: Project[];
    files: ProjectFile[];
    voiceInteractions: VoiceInteraction[];
    applicationStatus: ApplicationStatus;
  } {
    const projects = this.generateProjects(15);
    const files: ProjectFile[] = [];
    
    // Generate files for each project
    projects.forEach(project => {
      const projectFiles = this.generateProjectFiles(project.id, Math.floor(Math.random() * 30) + 10);
      files.push(...projectFiles);
    });

    const voiceInteractions = this.generateVoiceInteractions(100);
    const applicationStatus = this.generateApplicationStatus();

    return {
      projects,
      files,
      voiceInteractions,
      applicationStatus
    };
  }

  /**
   * Reset counters for consistent test data
   */
  static resetCounters(): void {
    this.projectIdCounter = 1;
    this.fileIdCounter = 1;
    this.voiceIdCounter = 1;
  }
}