import { Page, ElectronApplication, expect } from '@playwright/test';
import { _electron as electron } from 'playwright';
import path from 'path';
import fs from 'fs-extra';

export class TestUtils {
  /**
   * Launch Electron application with test configuration
   */
  static async launchElectronApp(options: {
    env?: Record<string, string>;
    args?: string[];
  } = {}): Promise<ElectronApplication> {
    const defaultEnv = {
      NODE_ENV: 'test',
      TEST_MODE: 'e2e',
      ...options.env
    };

    const defaultArgs = [
      path.join(__dirname, '../../../dist/main/main.js'),
      ...options.args || []
    ];

    return await electron.launch({
      args: defaultArgs,
      env: { ...process.env, ...defaultEnv }
    });
  }

  /**
   * Wait for application to be ready
   */
  static async waitForAppReady(page: Page, timeout = 10000): Promise<void> {
    await page.waitForLoadState('domcontentloaded');
    await page.waitForSelector('[data-testid="app-container"]', { timeout });
    await page.waitForTimeout(1000); // Additional stabilization time
  }

  /**
   * Simulate voice command
   */
  static async simulateVoiceCommand(
    page: Page, 
    transcript: string, 
    confidence = 0.9
  ): Promise<void> {
    await page.evaluate(({ transcript, confidence }) => {
      const voiceEvent = new CustomEvent('voiceCommandReceived', {
        detail: {
          transcript,
          confidence,
          isFinal: true,
          timestamp: Date.now()
        }
      });
      window.dispatchEvent(voiceEvent);
    }, { transcript, confidence });

    // Wait for command processing
    await page.waitForTimeout(500);
  }

  /**
   * Take screenshot with timestamp
   */
  static async takeTimestampedScreenshot(
    page: Page, 
    name: string
  ): Promise<void> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const screenshotPath = `test-results/screenshots/${name}-${timestamp}.png`;
    
    await fs.ensureDir(path.dirname(screenshotPath));
    await page.screenshot({ path: screenshotPath, fullPage: true });
  }

  /**
   * Wait for element with retry
   */
  static async waitForElementWithRetry(
    page: Page,
    selector: string,
    options: {
      timeout?: number;
      retries?: number;
      retryDelay?: number;
    } = {}
  ): Promise<boolean> {
    const { timeout = 5000, retries = 3, retryDelay = 1000 } = options;
    
    for (let i = 0; i < retries; i++) {
      try {
        await page.waitForSelector(selector, { timeout });
        return true;
      } catch (error) {
        if (i === retries - 1) throw error;
        await page.waitForTimeout(retryDelay);
      }
    }
    return false;
  }

  /**
   * Simulate user typing with realistic delays
   */
  static async typeWithDelay(
    page: Page,
    selector: string,
    text: string,
    delay = 50
  ): Promise<void> {
    const element = page.locator(selector);
    await element.click();
    
    for (const char of text) {
      await element.type(char);
      await page.waitForTimeout(delay);
    }
  }

  /**
   * Check for console errors
   */
  static async checkConsoleErrors(page: Page): Promise<string[]> {
    const errors: string[] = [];
    
    page.on('console', msg => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    return errors;
  }

  /**
   * Create test project structure
   */
  static async createTestProject(
    projectPath: string,
    projectType: 'react' | 'node' | 'python',
    projectName: string
  ): Promise<void> {
    await fs.ensureDir(projectPath);

    switch (projectType) {
      case 'react':
        await this.createReactProject(projectPath, projectName);
        break;
      case 'node':
        await this.createNodeProject(projectPath, projectName);
        break;
      case 'python':
        await this.createPythonProject(projectPath, projectName);
        break;
    }
  }

  private static async createReactProject(
    projectPath: string,
    projectName: string
  ): Promise<void> {
    // Create package.json
    await fs.writeJson(path.join(projectPath, 'package.json'), {
      name: projectName,
      version: '1.0.0',
      dependencies: {
        'react': '^18.0.0',
        'react-dom': '^18.0.0'
      },
      devDependencies: {
        '@types/react': '^18.0.0',
        'typescript': '^4.0.0'
      },
      scripts: {
        'start': 'react-scripts start',
        'build': 'react-scripts build'
      }
    });

    // Create src directory and App.tsx
    await fs.ensureDir(path.join(projectPath, 'src'));
    await fs.writeFile(path.join(projectPath, 'src', 'App.tsx'), `
import React from 'react';

function App() {
  return (
    <div className="App">
      <h1>${projectName}</h1>
      <p>React application for testing</p>
    </div>
  );
}

export default App;
    `);

    // Create README
    await fs.writeFile(path.join(projectPath, 'README.md'), `
# ${projectName}

This is a test React project created for e2e testing.

## Technologies
- React
- TypeScript
- CSS

## Features
- Component-based architecture
- Modern React hooks
- Responsive design
    `);
  }

  private static async createNodeProject(
    projectPath: string,
    projectName: string
  ): Promise<void> {
    // Create package.json
    await fs.writeJson(path.join(projectPath, 'package.json'), {
      name: projectName,
      version: '1.0.0',
      dependencies: {
        'express': '^4.18.0',
        'cors': '^2.8.5'
      },
      devDependencies: {
        '@types/node': '^18.0.0',
        'typescript': '^4.0.0'
      },
      scripts: {
        'start': 'node server.js',
        'dev': 'nodemon server.js'
      }
    });

    // Create server.js
    await fs.writeFile(path.join(projectPath, 'server.js'), `
const express = require('express');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ 
    message: 'Hello from ${projectName}!',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/status', (req, res) => {
  res.json({ 
    status: 'running',
    uptime: process.uptime()
  });
});

app.listen(port, () => {
  console.log(\`${projectName} server running on port \${port}\`);
});
    `);

    // Create README
    await fs.writeFile(path.join(projectPath, 'README.md'), `
# ${projectName}

This is a test Node.js project created for e2e testing.

## Technologies
- Node.js
- Express
- CORS

## API Endpoints
- GET / - Hello message
- GET /api/status - Server status
    `);
  }

  private static async createPythonProject(
    projectPath: string,
    projectName: string
  ): Promise<void> {
    // Create requirements.txt
    await fs.writeFile(path.join(projectPath, 'requirements.txt'), `
flask==2.0.0
requests==2.28.0
pandas==1.5.0
numpy==1.23.0
    `);

    // Create main.py
    await fs.writeFile(path.join(projectPath, 'main.py'), `
from flask import Flask, jsonify
import pandas as pd
import numpy as np

app = Flask(__name__)

@app.route('/')
def hello():
    return jsonify({
        'message': 'Hello from ${projectName}!',
        'framework': 'Flask',
        'python_version': '3.9+'
    })

@app.route('/api/data')
def get_data():
    # Sample data analysis
    data = np.random.randn(100)
    df = pd.DataFrame(data, columns=['values'])
    
    return jsonify({
        'mean': df['values'].mean(),
        'std': df['values'].std(),
        'count': len(df)
    })

if __name__ == '__main__':
    app.run(debug=True)
    `);

    // Create README
    await fs.writeFile(path.join(projectPath, 'README.md'), `
# ${projectName}

This is a test Python project created for e2e testing.

## Technologies
- Python
- Flask
- Pandas
- NumPy

## Features
- REST API
- Data analysis
- JSON responses
    `);
  }

  /**
   * Generate mock voice commands for testing
   */
  static getMockVoiceCommands(): Array<{
    transcript: string;
    confidence: number;
    expectedAction: string;
  }> {
    return [
      {
        transcript: 'list all projects',
        confidence: 0.95,
        expectedAction: 'list_projects'
      },
      {
        transcript: 'open React project',
        confidence: 0.88,
        expectedAction: 'open_project'
      },
      {
        transcript: 'analyze Python project',
        confidence: 0.85,
        expectedAction: 'analyze_project'
      },
      {
        transcript: 'show me Node backend',
        confidence: 0.82,
        expectedAction: 'show_project'
      },
      {
        transcript: 'find files in React app',
        confidence: 0.78,
        expectedAction: 'find_files'
      },
      {
        transcript: 'scan all projects',
        confidence: 0.91,
        expectedAction: 'scan_projects'
      },
      {
        transcript: 'show project statistics',
        confidence: 0.89,
        expectedAction: 'show_statistics'
      }
    ];
  }

  /**
   * Validate UI element accessibility
   */
  static async validateAccessibility(
    page: Page,
    selector: string
  ): Promise<{ valid: boolean; issues: string[] }> {
    const element = page.locator(selector);
    const issues: string[] = [];

    // Check for ARIA label
    const ariaLabel = await element.getAttribute('aria-label');
    const ariaLabelledBy = await element.getAttribute('aria-labelledby');
    
    if (!ariaLabel && !ariaLabelledBy) {
      const textContent = await element.textContent();
      if (!textContent || textContent.trim().length === 0) {
        issues.push('Element lacks accessible name (aria-label, aria-labelledby, or text content)');
      }
    }

    // Check for proper role
    const role = await element.getAttribute('role');
    const tagName = await element.evaluate(el => el.tagName.toLowerCase());
    
    if (tagName === 'button' && !role) {
      // Button elements have implicit role
    } else if (!role && ['div', 'span'].includes(tagName)) {
      issues.push('Interactive element should have explicit role');
    }

    // Check for keyboard accessibility
    const tabIndex = await element.getAttribute('tabindex');
    if (tabIndex === '-1') {
      issues.push('Element is not keyboard accessible (tabindex=-1)');
    }

    return {
      valid: issues.length === 0,
      issues
    };
  }

  /**
   * Performance measurement utilities
   */
  static async measurePageLoad(page: Page): Promise<{
    domContentLoaded: number;
    load: number;
    firstPaint: number;
  }> {
    const performanceData = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      return {
        domContentLoaded: nav.domContentLoadedEventEnd - nav.navigationStart,
        load: nav.loadEventEnd - nav.navigationStart,
        firstPaint: performance.getEntriesByType('paint')
          .find(entry => entry.name === 'first-paint')?.startTime || 0
      };
    });

    return performanceData;
  }

  /**
   * Memory usage monitoring
   */
  static async getMemoryUsage(page: Page): Promise<{
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
  }> {
    return await page.evaluate(() => {
      const memory = (performance as any).memory;
      return {
        usedJSHeapSize: memory?.usedJSHeapSize || 0,
        totalJSHeapSize: memory?.totalJSHeapSize || 0,
        jsHeapSizeLimit: memory?.jsHeapSizeLimit || 0
      };
    });
  }
}

/**
 * Test fixtures for common test data
 */
export const TestFixtures = {
  projects: [
    {
      id: 'test-react-1',
      name: 'E-commerce Frontend',
      type: 'react',
      path: '/test-projects/ecommerce-frontend',
      technologies: ['React', 'TypeScript', 'Redux']
    },
    {
      id: 'test-node-1',
      name: 'API Backend',
      type: 'node',
      path: '/test-projects/api-backend',
      technologies: ['Node.js', 'Express', 'MongoDB']
    },
    {
      id: 'test-python-1',
      name: 'Data Analysis',
      type: 'python',
      path: '/test-projects/data-analysis',
      technologies: ['Python', 'Pandas', 'Flask']
    }
  ],

  voiceCommands: [
    'list all projects',
    'open React project',
    'show me Python projects',
    'analyze Node.js backend',
    'find TypeScript files',
    'scan project directory'
  ],

  testConfig: {
    scanDirectories: ['/test-projects'],
    voiceSettings: {
      provider: 'mock',
      language: 'en-US',
      confidence: 0.8
    },
    exclusionPatterns: ['node_modules', '.git', '*.log']
  }
};