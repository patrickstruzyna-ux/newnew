import * as fs from 'fs-extra';
import * as path from 'path';
import { ProjectType } from '../../types';

/**
 * Test Project Structure Generator
 * Creates realistic project folder structures for comprehensive testing
 */
export class TestProjectGenerator {
  private static baseTestDir = path.join(process.cwd(), 'test-projects');

  /**
   * Generate all test project structures
   */
  static async generateAllTestProjects(): Promise<string[]> {
    const projectPaths: string[] = [];
    await fs.ensureDir(this.baseTestDir);

    const projects = [
      { name: 'react-ecommerce-frontend', type: ProjectType.REACT },
      { name: 'vue-task-manager', type: ProjectType.VUE },
      { name: 'node-blog-api', type: ProjectType.NODE },
      { name: 'python-data-analytics', type: ProjectType.PYTHON },
      { name: 'express-mobile-backend', type: ProjectType.NODE },
      { name: 'flask-weather-service', type: ProjectType.PYTHON }
    ];

    for (const project of projects) {
      const projectPath = await this.generateProjectStructure(project.name, project.type);
      projectPaths.push(projectPath);
    }

    return projectPaths;
  }

  /**
   * Generate a single project structure
   */
  static async generateProjectStructure(projectName: string, projectType: ProjectType): Promise<string> {
    const projectPath = path.join(this.baseTestDir, projectName);
    await fs.ensureDir(projectPath);

    switch (projectType) {
      case ProjectType.REACT:
        await this.generateReactProject(projectPath, projectName);
        break;
      case ProjectType.VUE:
        await this.generateVueProject(projectPath, projectName);
        break;
      case ProjectType.NODE:
        await this.generateNodeProject(projectPath, projectName);
        break;
      case ProjectType.PYTHON:
        await this.generatePythonProject(projectPath, projectName);
        break;
      default:
        await this.generateGenericProject(projectPath, projectName);
    }

    await this.addCommonFiles(projectPath, projectName);
    return projectPath;
  }

  /**
   * Generate React project structure
   */
  private static async generateReactProject(projectPath: string, projectName: string): Promise<void> {
    const dirs = ['src/components', 'src/pages', 'src/hooks', 'src/utils', 'public', 'tests'];
    
    for (const dir of dirs) {
      await fs.ensureDir(path.join(projectPath, dir));
    }

    const packageJson = {
      name: projectName,
      version: '1.0.0',
      dependencies: {
        'react': '^18.2.0',
        'react-dom': '^18.2.0',
        'typescript': '^5.0.0'
      },
      scripts: {
        'start': 'vite',
        'build': 'vite build',
        'test': 'jest'
      }
    };
    await fs.writeJson(path.join(projectPath, 'package.json'), packageJson, { spaces: 2 });

    const appComponent = `import React from 'react';

function App() {
  return (
    <div className="App">
      <h1>${projectName}</h1>
      <p>React application for testing</p>
    </div>
  );
}

export default App;`;
    await fs.writeFile(path.join(projectPath, 'src/App.tsx'), appComponent);
  }

  /**
   * Generate Vue project structure
   */
  private static async generateVueProject(projectPath: string, projectName: string): Promise<void> {
    const dirs = ['src/components', 'src/views', 'src/store', 'public', 'tests'];
    
    for (const dir of dirs) {
      await fs.ensureDir(path.join(projectPath, dir));
    }

    const packageJson = {
      name: projectName,
      version: '1.0.0',
      dependencies: {
        'vue': '^3.2.0',
        'vue-router': '^4.1.0'
      }
    };
    await fs.writeJson(path.join(projectPath, 'package.json'), packageJson, { spaces: 2 });

    const vueApp = `<template>
  <div id="app">
    <h1>${projectName}</h1>
    <router-view/>
  </div>
</template>`;
    await fs.writeFile(path.join(projectPath, 'src/App.vue'), vueApp);
  }

  /**
   * Generate Node.js project structure
   */
  private static async generateNodeProject(projectPath: string, projectName: string): Promise<void> {
    const dirs = ['src/controllers', 'src/models', 'src/routes', 'tests'];
    
    for (const dir of dirs) {
      await fs.ensureDir(path.join(projectPath, dir));
    }

    const packageJson = {
      name: projectName,
      version: '1.0.0',
      dependencies: {
        'express': '^4.18.2',
        'mongoose': '^7.0.0'
      },
      scripts: {
        'start': 'node src/server.js',
        'dev': 'nodemon src/server.js'
      }
    };
    await fs.writeJson(path.join(projectPath, 'package.json'), packageJson, { spaces: 2 });

    const serverFile = `const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.json({ message: 'Welcome to ${projectName}' });
});

app.listen(PORT, () => {
  console.log(\`Server running on port \${PORT}\`);
});`;
    await fs.writeFile(path.join(projectPath, 'src/server.js'), serverFile);
  }

  /**
   * Generate Python project structure
   */
  private static async generatePythonProject(projectPath: string, projectName: string): Promise<void> {
    const dirs = ['src', 'tests', 'docs'];
    
    for (const dir of dirs) {
      await fs.ensureDir(path.join(projectPath, dir));
    }

    const requirements = `flask==2.3.3
pandas==2.1.3
numpy==1.25.2
requests==2.31.0`;
    await fs.writeFile(path.join(projectPath, 'requirements.txt'), requirements);

    const appFile = `from flask import Flask, jsonify

app = Flask(__name__)

@app.route('/')
def home():
    return jsonify({'message': 'Welcome to ${projectName}'})

if __name__ == '__main__':
    app.run(debug=True)`;
    await fs.writeFile(path.join(projectPath, 'src/app.py'), appFile);
  }

  /**
   * Generate generic project structure
   */
  private static async generateGenericProject(projectPath: string, projectName: string): Promise<void> {
    const dirs = ['src', 'docs', 'tests'];
    
    for (const dir of dirs) {
      await fs.ensureDir(path.join(projectPath, dir));
    }

    const mainFile = `// ${projectName} - Main file
console.log('Hello from ${projectName}');`;
    await fs.writeFile(path.join(projectPath, 'src/main.js'), mainFile);
  }

  /**
   * Add common files to all projects
   */
  private static async addCommonFiles(projectPath: string, projectName: string): Promise<void> {
    // README.md
    const readme = `# ${projectName}

This is a test project created for comprehensive testing of the Project Inventory Voice App.

## Description
${projectName} serves as a realistic project structure for testing various features including:
- Project detection and scanning
- File analysis and categorization
- Dependency parsing
- Voice command processing

## Features
- Realistic file structure
- Proper dependency declarations
- Documentation files
- Test files

## Technologies
See package.json or requirements.txt for dependencies.

## Installation
\`\`\`bash
# For Node.js projects
npm install

# For Python projects
pip install -r requirements.txt
\`\`\`

## Usage
Refer to the scripts section in package.json or run the main application file.`;
    await fs.writeFile(path.join(projectPath, 'README.md'), readme);

    // .gitignore
    const gitignore = `node_modules/
*.log
.env
.env.local
dist/
build/
coverage/
.nyc_output/
__pycache__/
*.pyc
.pytest_cache/
.coverage
.DS_Store
Thumbs.db`;
    await fs.writeFile(path.join(projectPath, '.gitignore'), gitignore);

    // .env.example
    const envExample = `# Environment variables for ${projectName}
NODE_ENV=development
PORT=3000
DATABASE_URL=mongodb://localhost:27017/${projectName}
API_KEY=your-api-key-here`;
    await fs.writeFile(path.join(projectPath, '.env.example'), envExample);

    // Test file
    const testFile = `// Test file for ${projectName}
describe('${projectName}', () => {
  test('should initialize correctly', () => {
    expect(true).toBe(true);
  });
});`;
    await fs.writeFile(path.join(projectPath, 'tests/main.test.js'), testFile);
  }

  /**
   * Clean up test projects
   */
  static async cleanupTestProjects(): Promise<void> {
    if (await fs.pathExists(this.baseTestDir)) {
      await fs.remove(this.baseTestDir);
    }
  }

  /**
   * Get test project paths
   */
  static async getTestProjectPaths(): Promise<string[]> {
    if (!await fs.pathExists(this.baseTestDir)) {
      return [];
    }

    const items = await fs.readdir(this.baseTestDir);
    const paths: string[] = [];

    for (const item of items) {
      const itemPath = path.join(this.baseTestDir, item);
      const stat = await fs.stat(itemPath);
      if (stat.isDirectory()) {
        paths.push(itemPath);
      }
    }

    return paths;
  }
}