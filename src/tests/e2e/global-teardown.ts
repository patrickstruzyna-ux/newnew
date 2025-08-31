import { FullConfig } from '@playwright/test';
import fs from 'fs-extra';
import path from 'path';

async function globalTeardown(config: FullConfig) {
  console.log('🧹 Cleaning up Playwright test environment...');

  try {
    // Clean up test projects (optional - might want to keep for debugging)
    if (process.env.CLEAN_TEST_DATA === 'true') {
      const testProjectsDir = path.join(process.cwd(), 'test-projects');
      if (await fs.pathExists(testProjectsDir)) {
        await fs.remove(testProjectsDir);
        console.log('🗑️ Test projects cleaned up');
      }
    }

    // Clean up test database
    const testDbPath = path.join(process.cwd(), 'test-data', 'test-inventory.db');
    if (await fs.pathExists(testDbPath)) {
      await fs.remove(testDbPath);
      console.log('🗑️ Test database cleaned up');
    }

    // Archive test results if in CI
    if (process.env.CI) {
      await archiveTestResults();
    }

    console.log('✅ Test environment cleanup complete');
  } catch (error) {
    console.error('❌ Error during cleanup:', error);
    // Don't throw - cleanup failures shouldn't fail the tests
  }
}

async function archiveTestResults() {
  console.log('📦 Archiving test results...');
  
  const resultsDir = path.join(process.cwd(), 'test-results');
  const archiveDir = path.join(process.cwd(), 'test-archives');
  
  if (await fs.pathExists(resultsDir)) {
    await fs.ensureDir(archiveDir);
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archivePath = path.join(archiveDir, `test-results-${timestamp}`);
    
    await fs.copy(resultsDir, archivePath);
    console.log(`📦 Test results archived to: ${archivePath}`);
  }
}

export default globalTeardown;