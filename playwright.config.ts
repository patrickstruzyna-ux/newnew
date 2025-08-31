import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for end-to-end testing
 * Specifically configured for Electron application testing
 */
export default defineConfig({
  testDir: './src/tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ['html'],
    ['json', { outputFile: 'test-results/e2e-results.json' }],
    ['junit', { outputFile: 'test-results/e2e-results.xml' }]
  ],
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    baseURL: 'http://localhost:3000', // Renderer process URL
  },

  projects: [
    {
      name: 'electron-main',
      testMatch: '**/electron-main.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // Electron-specific configuration
        launchOptions: {
          executablePath: require('electron'), // Use local electron
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-web-security',
            '--allow-running-insecure-content',
            '--disable-features=VizDisplayCompositor',
            './dist/main/main.js' // Path to main process
          ],
        },
      },
    },
    {
      name: 'electron-renderer',
      testMatch: '**/electron-renderer.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // Test renderer process in isolation
        browserName: 'chromium',
      },
    },
    {
      name: 'voice-integration',
      testMatch: '**/voice-*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // Voice testing specific configuration
        permissions: ['microphone'],
        launchOptions: {
          args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            '--use-file-for-fake-audio-capture=./src/tests/fixtures/test-audio.wav'
          ],
        },
      },
    }
  ],

  webServer: process.env.CI ? undefined : {
    command: 'npm run dev:renderer',
    port: 3000,
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },

  // Global setup and teardown
  globalSetup: require.resolve('./src/tests/e2e/global-setup'),
  globalTeardown: require.resolve('./src/tests/e2e/global-teardown'),

  expect: {
    timeout: 5000,
  },

  timeout: 30000,
});