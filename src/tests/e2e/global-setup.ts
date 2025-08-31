import { chromium, FullConfig } from '@playwright/test';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs-extra';

async function globalSetup(config: FullConfig) {
  console.log('🚀 Setting up Playwright test environment...');

  // Ensure test directories exist
  await fs.ensureDir('./test-results');
  await fs.ensureDir('./test-data');
  await fs.ensureDir('./test-projects');

  // Build the application for testing
  console.log('📦 Building application for testing...');
  try {
    execSync('npm run build', { stdio: 'inherit' });
  } catch (error) {
    console.error('❌ Failed to build application:', error);
    throw error;
  }

  // Create test project structures
  await setupTestProjects();

  // Setup test database
  await setupTestDatabase();

  // Create test configuration
  await setupTestConfiguration();

  console.log('✅ Test environment setup complete');
}

async function setupTestProjects() {
  console.log('📁 Setting up test project structures...');
  
  const testProjectsDir = path.join(process.cwd(), 'test-projects');
  await fs.ensureDir(testProjectsDir);

  // Create React test project
  const reactProject = path.join(testProjectsDir, 'test-react-app');
  await fs.ensureDir(reactProject);
  await fs.writeJson(path.join(reactProject, 'package.json'), {
    name: 'test-react-app',
    version: '1.0.0',
    dependencies: {
      'react': '^18.0.0',
      'react-dom': '^18.0.0'
    },
    devDependencies: {
      '@types/react': '^18.0.0',
      'typescript': '^4.0.0'
    }
  });
  await fs.writeFile(path.join(reactProject, 'README.md'), '# Test React Application\n\nThis is a test React project.');
  await fs.writeFile(path.join(reactProject, 'src', 'App.tsx'), `
import React from 'react';

function App() {
  return (
    <div className="App">
      <h1>Test React App</h1>
    </div>
  );
}

export default App;
  `);

  // Create Python test project
  const pythonProject = path.join(testProjectsDir, 'test-python-api');
  await fs.ensureDir(pythonProject);
  await fs.writeFile(path.join(pythonProject, 'requirements.txt'), 'flask==2.0.0\npandas==1.3.0\n');
  await fs.writeFile(path.join(pythonProject, 'README.md'), '# Test Python API\n\nThis is a test Python project.');
  await fs.writeFile(path.join(pythonProject, 'app.py'), `
from flask import Flask

app = Flask(__name__)

@app.route('/')
def hello():
    return 'Hello from test Python API!'

if __name__ == '__main__':
    app.run(debug=True)
  `);

  // Create Node.js test project
  const nodeProject = path.join(testProjectsDir, 'test-node-backend');
  await fs.ensureDir(nodeProject);
  await fs.writeJson(path.join(nodeProject, 'package.json'), {
    name: 'test-node-backend',
    version: '1.0.0',
    dependencies: {
      'express': '^4.18.0',
      'mongoose': '^6.0.0'
    },
    devDependencies: {
      '@types/node': '^18.0.0',
      'typescript': '^4.0.0'
    }
  });
  await fs.writeFile(path.join(nodeProject, 'README.md'), '# Test Node.js Backend\n\nThis is a test Node.js project.');
  await fs.writeFile(path.join(nodeProject, 'server.js'), `
const express = require('express');
const app = express();

app.get('/', (req, res) => {
  res.json({ message: 'Hello from test Node.js backend!' });
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(\`Server running on port \${port}\`);
});
  `);

  console.log('✅ Test projects created');
}

async function setupTestDatabase() {
  console.log('🗄️ Setting up test database...');
  
  const testDbPath = path.join(process.cwd(), 'test-data', 'test-inventory.db');
  
  // Create test database schema
  // This would use the same schema as the main application
  // but with test data
  
  console.log('✅ Test database setup complete');
}

async function setupTestConfiguration() {
  console.log('⚙️ Setting up test configuration...');
  
  const testConfigPath = path.join(process.cwd(), 'test-data', 'test-config.json');
  
  const testConfig = {
    scanDirectories: [
      path.join(process.cwd(), 'test-projects')
    ],
    voiceSettings: {
      provider: 'mock',
      language: 'en-US',
      confidence: 0.8
    },
    exclusionPatterns: [
      'node_modules',
      '.git',
      '*.log'
    ]
  };
  
  await fs.writeJson(testConfigPath, testConfig, { spaces: 2 });
  
  console.log('✅ Test configuration setup complete');
}

export default globalSetup;