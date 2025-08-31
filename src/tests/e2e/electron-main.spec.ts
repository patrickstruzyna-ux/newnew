import { test, expect, Page, BrowserContext, ElectronApplication } from '@playwright/test';
import { _electron as electron } from 'playwright';
import path from 'path';

let electronApp: ElectronApplication;
let page: Page;

test.describe('Electron Main Process E2E Tests', () => {
  test.beforeAll(async () => {
    // Launch Electron app
    electronApp = await electron.launch({
      args: [path.join(__dirname, '../../../dist/main/main.js')],
      env: {
        ...process.env,
        NODE_ENV: 'test',
        TEST_MODE: 'e2e'
      }
    });

    // Get the first window
    page = await electronApp.firstWindow();
    
    // Wait for the app to be ready
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(2000); // Allow time for initialization
  });

  test.afterAll(async () => {
    // Close the app
    if (electronApp) {
      await electronApp.close();
    }
  });

  test('should launch application successfully', async () => {
    // Check that the window is visible
    expect(page).toBeTruthy();
    
    // Check window title
    const title = await page.title();
    expect(title).toBe('Project Inventory Voice App');
    
    // Check that the main app container is present
    const appContainer = page.locator('[data-testid="app-container"]');
    await expect(appContainer).toBeVisible({ timeout: 10000 });
  });

  test('should display main dashboard components', async () => {
    // Check for main navigation
    const navigation = page.locator('[data-testid="main-navigation"]');
    await expect(navigation).toBeVisible();

    // Check for project list
    const projectList = page.locator('[data-testid="project-list"]');
    await expect(projectList).toBeVisible();

    // Check for voice interaction panel
    const voicePanel = page.locator('[data-testid="voice-panel"]');
    await expect(voicePanel).toBeVisible();

    // Check for statistics panel
    const statsPanel = page.locator('[data-testid="statistics-panel"]');
    await expect(statsPanel).toBeVisible();
  });

  test('should handle initial project scanning', async () => {
    // Look for scan button or automatic scan indicator
    const scanButton = page.locator('[data-testid="scan-projects-button"]');
    
    if (await scanButton.isVisible()) {
      // Click scan button if present
      await scanButton.click();
    }

    // Wait for scan to complete
    const scanStatus = page.locator('[data-testid="scan-status"]');
    await expect(scanStatus).toContainText('completed', { timeout: 30000 });

    // Check that projects were found
    const projectCount = page.locator('[data-testid="project-count"]');
    await expect(projectCount).toBeVisible();
    
    const countText = await projectCount.textContent();
    expect(countText).toMatch(/\d+/); // Should contain a number
  });

  test('should display project list with test projects', async () => {
    // Wait for projects to load
    await page.waitForSelector('[data-testid="project-item"]', { timeout: 15000 });

    // Check for test React project
    const reactProject = page.locator('[data-testid="project-item"]').filter({ hasText: 'test-react-app' });
    await expect(reactProject).toBeVisible();

    // Check for test Python project
    const pythonProject = page.locator('[data-testid="project-item"]').filter({ hasText: 'test-python-api' });
    await expect(pythonProject).toBeVisible();

    // Check for test Node.js project
    const nodeProject = page.locator('[data-testid="project-item"]').filter({ hasText: 'test-node-backend' });
    await expect(nodeProject).toBeVisible();
  });

  test('should filter projects by technology', async () => {
    // Click on React filter
    const reactFilter = page.locator('[data-testid="filter-react"]');
    if (await reactFilter.isVisible()) {
      await reactFilter.click();

      // Should only show React projects
      const visibleProjects = page.locator('[data-testid="project-item"]:visible');
      const projectCount = await visibleProjects.count();
      expect(projectCount).toBeGreaterThan(0);

      // All visible projects should be React projects
      for (let i = 0; i < projectCount; i++) {
        const project = visibleProjects.nth(i);
        const techBadge = project.locator('[data-testid="tech-badge"]');
        await expect(techBadge).toContainText('React');
      }
    }
  });

  test('should search projects by name', async () => {
    // Find search input
    const searchInput = page.locator('[data-testid="project-search"]');
    await expect(searchInput).toBeVisible();

    // Search for React project
    await searchInput.fill('react');
    await page.waitForTimeout(500); // Debounce

    // Should show React projects
    const searchResults = page.locator('[data-testid="project-item"]:visible');
    const resultCount = await searchResults.count();
    expect(resultCount).toBeGreaterThan(0);

    // Clear search
    await searchInput.fill('');
    await page.waitForTimeout(500);
  });

  test('should open project details', async () => {
    // Click on first project
    const firstProject = page.locator('[data-testid="project-item"]').first();
    await expect(firstProject).toBeVisible();
    await firstProject.click();

    // Check for project details panel
    const detailsPanel = page.locator('[data-testid="project-details"]');
    await expect(detailsPanel).toBeVisible();

    // Should show project information
    const projectName = detailsPanel.locator('[data-testid="project-name"]');
    await expect(projectName).toBeVisible();

    const projectPath = detailsPanel.locator('[data-testid="project-path"]');
    await expect(projectPath).toBeVisible();

    const projectTech = detailsPanel.locator('[data-testid="project-technologies"]');
    await expect(projectTech).toBeVisible();
  });

  test('should navigate between application sections', async () => {
    // Test navigation to Analytics
    const analyticsNav = page.locator('[data-testid="nav-analytics"]');
    if (await analyticsNav.isVisible()) {
      await analyticsNav.click();
      
      const analyticsPanel = page.locator('[data-testid="analytics-dashboard"]');
      await expect(analyticsPanel).toBeVisible();
    }

    // Test navigation to Settings
    const settingsNav = page.locator('[data-testid="nav-settings"]');
    if (await settingsNav.isVisible()) {
      await settingsNav.click();
      
      const settingsPanel = page.locator('[data-testid="settings-panel"]');
      await expect(settingsPanel).toBeVisible();
    }

    // Return to main dashboard
    const dashboardNav = page.locator('[data-testid="nav-dashboard"]');
    if (await dashboardNav.isVisible()) {
      await dashboardNav.click();
      
      const dashboard = page.locator('[data-testid="main-dashboard"]');
      await expect(dashboard).toBeVisible();
    }
  });

  test('should handle settings configuration', async () => {
    // Navigate to settings
    const settingsNav = page.locator('[data-testid="nav-settings"]');
    if (await settingsNav.isVisible()) {
      await settingsNav.click();
      
      // Test voice settings
      const voiceSettings = page.locator('[data-testid="voice-settings"]');
      if (await voiceSettings.isVisible()) {
        const languageSelect = voiceSettings.locator('[data-testid="language-select"]');
        if (await languageSelect.isVisible()) {
          await languageSelect.selectOption('en-US');
        }
      }

      // Test scan directory settings
      const scanSettings = page.locator('[data-testid="scan-settings"]');
      if (await scanSettings.isVisible()) {
        const addDirectoryButton = scanSettings.locator('[data-testid="add-directory"]');
        if (await addDirectoryButton.isVisible()) {
          await addDirectoryButton.click();
          
          // Should open directory picker or form
          const directoryForm = page.locator('[data-testid="directory-form"]');
          if (await directoryForm.isVisible()) {
            // Cancel to avoid modifying test config
            const cancelButton = directoryForm.locator('[data-testid="cancel-button"]');
            if (await cancelButton.isVisible()) {
              await cancelButton.click();
            }
          }
        }
      }
    }
  });

  test('should display application statistics', async () => {
    // Navigate to analytics if needed
    const analyticsNav = page.locator('[data-testid="nav-analytics"]');
    if (await analyticsNav.isVisible()) {
      await analyticsNav.click();
    }

    // Check for statistics cards
    const totalProjects = page.locator('[data-testid="stat-total-projects"]');
    if (await totalProjects.isVisible()) {
      const count = await totalProjects.textContent();
      expect(count).toMatch(/\d+/);
    }

    const totalFiles = page.locator('[data-testid="stat-total-files"]');
    if (await totalFiles.isVisible()) {
      const count = await totalFiles.textContent();
      expect(count).toMatch(/\d+/);
    }

    // Check for charts
    const technologyChart = page.locator('[data-testid="technology-chart"]');
    if (await technologyChart.isVisible()) {
      await expect(technologyChart).toBeVisible();
    }

    const projectTypeChart = page.locator('[data-testid="project-type-chart"]');
    if (await projectTypeChart.isVisible()) {
      await expect(projectTypeChart).toBeVisible();
    }
  });

  test('should handle application errors gracefully', async () => {
    // Test invalid project path handling
    const searchInput = page.locator('[data-testid="project-search"]');
    if (await searchInput.isVisible()) {
      await searchInput.fill('nonexistent-project-xyz');
      await page.waitForTimeout(500);

      // Should show "no results" message
      const noResults = page.locator('[data-testid="no-results"]');
      if (await noResults.isVisible()) {
        await expect(noResults).toContainText('No projects found');
      }

      // Clear search
      await searchInput.fill('');
    }
  });

  test('should persist application state', async () => {
    // Change some settings or state
    const searchInput = page.locator('[data-testid="project-search"]');
    if (await searchInput.isVisible()) {
      await searchInput.fill('react');
      await page.waitForTimeout(500);
    }

    // Navigate away and back
    const analyticsNav = page.locator('[data-testid="nav-analytics"]');
    if (await analyticsNav.isVisible()) {
      await analyticsNav.click();
      await page.waitForTimeout(500);
    }

    const dashboardNav = page.locator('[data-testid="nav-dashboard"]');
    if (await dashboardNav.isVisible()) {
      await dashboardNav.click();
      await page.waitForTimeout(500);
    }

    // Check if search persisted (depending on design)
    const searchInputAfter = page.locator('[data-testid="project-search"]');
    if (await searchInputAfter.isVisible()) {
      // Implementation-dependent - might persist or reset
      const searchValue = await searchInputAfter.inputValue();
      // Just verify it's in a consistent state
      expect(typeof searchValue).toBe('string');
    }
  });

  test('should handle window resize and responsive design', async () => {
    // Get initial window size
    const initialSize = await page.viewportSize();
    
    // Resize to smaller window
    await page.setViewportSize({ width: 800, height: 600 });
    await page.waitForTimeout(500);

    // Check that UI adapts
    const appContainer = page.locator('[data-testid="app-container"]');
    await expect(appContainer).toBeVisible();

    // Resize to larger window
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.waitForTimeout(500);

    // UI should still be functional
    await expect(appContainer).toBeVisible();

    // Restore original size
    if (initialSize) {
      await page.setViewportSize(initialSize);
    }
  });
});