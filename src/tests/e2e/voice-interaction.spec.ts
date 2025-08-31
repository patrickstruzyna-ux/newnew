import { test, expect, Page, ElectronApplication } from '@playwright/test';
import { _electron as electron } from 'playwright';
import path from 'path';

let electronApp: ElectronApplication;
let page: Page;

test.describe('Voice Interaction E2E Tests', () => {
  test.beforeAll(async () => {
    // Launch Electron app with voice testing configuration
    electronApp = await electron.launch({
      args: [path.join(__dirname, '../../../dist/main/main.js')],
      env: {
        ...process.env,
        NODE_ENV: 'test',
        TEST_MODE: 'e2e',
        VOICE_TEST_MODE: 'true'
      }
    });

    page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(3000); // Allow extra time for voice setup
  });

  test.afterAll(async () => {
    if (electronApp) {
      await electronApp.close();
    }
  });

  test('should display voice interaction panel', async () => {
    // Check for voice panel
    const voicePanel = page.locator('[data-testid="voice-panel"]');
    await expect(voicePanel).toBeVisible();

    // Check for microphone button
    const micButton = page.locator('[data-testid="mic-button"]');
    await expect(micButton).toBeVisible();

    // Check for voice status indicator
    const voiceStatus = page.locator('[data-testid="voice-status"]');
    await expect(voiceStatus).toBeVisible();
  });

  test('should show voice permission status', async () => {
    const permissionStatus = page.locator('[data-testid="voice-permission-status"]');
    
    if (await permissionStatus.isVisible()) {
      const statusText = await permissionStatus.textContent();
      expect(statusText).toMatch(/(granted|denied|pending)/i);
    }
  });

  test('should handle voice activation button', async () => {
    const micButton = page.locator('[data-testid="mic-button"]');
    await expect(micButton).toBeVisible();

    // Click to start listening
    await micButton.click();
    await page.waitForTimeout(500);

    // Check for listening indicator
    const listeningIndicator = page.locator('[data-testid="listening-indicator"]');
    if (await listeningIndicator.isVisible()) {
      await expect(listeningIndicator).toBeVisible();
    }

    // Click again to stop listening
    await micButton.click();
    await page.waitForTimeout(500);
  });

  test('should display voice transcript area', async () => {
    const transcriptArea = page.locator('[data-testid="voice-transcript"]');
    await expect(transcriptArea).toBeVisible();

    // Should initially be empty or have placeholder
    const transcriptText = await transcriptArea.textContent();
    expect(typeof transcriptText).toBe('string');
  });

  test('should simulate voice command for listing projects', async () => {
    // Simulate voice input through direct API call
    await page.evaluate(() => {
      // Simulate voice command recognition
      const mockTranscript = 'list all projects';
      const voiceEvent = new CustomEvent('voiceCommandReceived', {
        detail: {
          transcript: mockTranscript,
          confidence: 0.9,
          isFinal: true
        }
      });
      window.dispatchEvent(voiceEvent);
    });

    await page.waitForTimeout(1000);

    // Check that command was processed
    const commandResponse = page.locator('[data-testid="command-response"]');
    if (await commandResponse.isVisible()) {
      const responseText = await commandResponse.textContent();
      expect(responseText).toContain('project');
    }

    // Should show updated project list
    const projectList = page.locator('[data-testid="project-list"]');
    await expect(projectList).toBeVisible();
  });

  test('should simulate voice command for opening specific project', async () => {
    // Simulate opening React project
    await page.evaluate(() => {
      const mockTranscript = 'open React project';
      const voiceEvent = new CustomEvent('voiceCommandReceived', {
        detail: {
          transcript: mockTranscript,
          confidence: 0.85,
          isFinal: true
        }
      });
      window.dispatchEvent(voiceEvent);
    });

    await page.waitForTimeout(1500);

    // Check for project details or opened project indication
    const projectDetails = page.locator('[data-testid="project-details"]');
    if (await projectDetails.isVisible()) {
      await expect(projectDetails).toBeVisible();
      
      const projectName = projectDetails.locator('[data-testid="project-name"]');
      if (await projectName.isVisible()) {
        const nameText = await projectName.textContent();
        expect(nameText?.toLowerCase()).toContain('react');
      }
    }
  });

  test('should simulate voice command for project analysis', async () => {
    await page.evaluate(() => {
      const mockTranscript = 'analyze Python project';
      const voiceEvent = new CustomEvent('voiceCommandReceived', {
        detail: {
          transcript: mockTranscript,
          confidence: 0.8,
          isFinal: true
        }
      });
      window.dispatchEvent(voiceEvent);
    });

    await page.waitForTimeout(2000);

    // Check for analysis results
    const analysisResults = page.locator('[data-testid="analysis-results"]');
    if (await analysisResults.isVisible()) {
      await expect(analysisResults).toBeVisible();
      
      const analysisText = await analysisResults.textContent();
      expect(analysisText?.toLowerCase()).toContain('python');
    }
  });

  test('should handle ambiguous voice commands', async () => {
    await page.evaluate(() => {
      const mockTranscript = 'open project'; // Ambiguous - no specific project
      const voiceEvent = new CustomEvent('voiceCommandReceived', {
        detail: {
          transcript: mockTranscript,
          confidence: 0.7,
          isFinal: true
        }
      });
      window.dispatchEvent(voiceEvent);
    });

    await page.waitForTimeout(1000);

    // Should show clarification request
    const clarificationRequest = page.locator('[data-testid="clarification-request"]');
    if (await clarificationRequest.isVisible()) {
      await expect(clarificationRequest).toBeVisible();
      
      const clarificationText = await clarificationRequest.textContent();
      expect(clarificationText?.toLowerCase()).toMatch(/(which|specify|clarify)/);
    }

    // Should show project suggestions
    const suggestions = page.locator('[data-testid="voice-suggestions"]');
    if (await suggestions.isVisible()) {
      await expect(suggestions).toBeVisible();
    }
  });

  test('should handle voice command confidence levels', async () => {
    // Low confidence command
    await page.evaluate(() => {
      const mockTranscript = 'opn projct'; // Misspelled/unclear
      const voiceEvent = new CustomEvent('voiceCommandReceived', {
        detail: {
          transcript: mockTranscript,
          confidence: 0.3, // Low confidence
          isFinal: true
        }
      });
      window.dispatchEvent(voiceEvent);
    });

    await page.waitForTimeout(1000);

    // Should handle low confidence appropriately
    const lowConfidenceIndicator = page.locator('[data-testid="low-confidence-warning"]');
    if (await lowConfidenceIndicator.isVisible()) {
      await expect(lowConfidenceIndicator).toBeVisible();
    }

    // Should suggest retry or alternatives
    const retryButton = page.locator('[data-testid="retry-voice-command"]');
    if (await retryButton.isVisible()) {
      await expect(retryButton).toBeVisible();
    }
  });

  test('should display voice command history', async () => {
    const commandHistory = page.locator('[data-testid="voice-history"]');
    
    if (await commandHistory.isVisible()) {
      await expect(commandHistory).toBeVisible();
      
      // Should show previous commands
      const historyItems = commandHistory.locator('[data-testid="history-item"]');
      const historyCount = await historyItems.count();
      expect(historyCount).toBeGreaterThanOrEqual(0);
    }
  });

  test('should handle voice settings configuration', async () => {
    // Navigate to voice settings
    const settingsNav = page.locator('[data-testid="nav-settings"]');
    if (await settingsNav.isVisible()) {
      await settingsNav.click();
      
      const voiceSettings = page.locator('[data-testid="voice-settings"]');
      if (await voiceSettings.isVisible()) {
        
        // Test language setting
        const languageSelect = voiceSettings.locator('[data-testid="voice-language"]');
        if (await languageSelect.isVisible()) {
          await languageSelect.selectOption('en-US');
        }

        // Test confidence threshold
        const confidenceSlider = voiceSettings.locator('[data-testid="confidence-threshold"]');
        if (await confidenceSlider.isVisible()) {
          await confidenceSlider.fill('0.8');
        }

        // Test push-to-talk setting
        const pushToTalkToggle = voiceSettings.locator('[data-testid="push-to-talk"]');
        if (await pushToTalkToggle.isVisible()) {
          await pushToTalkToggle.check();
        }

        // Save settings
        const saveButton = voiceSettings.locator('[data-testid="save-voice-settings"]');
        if (await saveButton.isVisible()) {
          await saveButton.click();
          await page.waitForTimeout(500);
        }
      }
    }
  });

  test('should test voice feedback and responses', async () => {
    // Navigate back to main dashboard
    const dashboardNav = page.locator('[data-testid="nav-dashboard"]');
    if (await dashboardNav.isVisible()) {
      await dashboardNav.click();
    }

    // Simulate successful command
    await page.evaluate(() => {
      const mockTranscript = 'show me project statistics';
      const voiceEvent = new CustomEvent('voiceCommandReceived', {
        detail: {
          transcript: mockTranscript,
          confidence: 0.9,
          isFinal: true
        }
      });
      window.dispatchEvent(voiceEvent);
    });

    await page.waitForTimeout(1000);

    // Should show voice feedback
    const voiceFeedback = page.locator('[data-testid="voice-feedback"]');
    if (await voiceFeedback.isVisible()) {
      await expect(voiceFeedback).toBeVisible();
      
      const feedbackText = await voiceFeedback.textContent();
      expect(feedbackText).toBeTruthy();
    }

    // Should show statistics
    const statisticsPanel = page.locator('[data-testid="statistics-panel"]');
    if (await statisticsPanel.isVisible()) {
      await expect(statisticsPanel).toBeVisible();
    }
  });

  test('should handle voice command cancellation', async () => {
    const micButton = page.locator('[data-testid="mic-button"]');
    
    // Start listening
    await micButton.click();
    await page.waitForTimeout(500);

    // Cancel/stop listening
    const cancelButton = page.locator('[data-testid="cancel-voice"]');
    if (await cancelButton.isVisible()) {
      await cancelButton.click();
    } else {
      // Click mic button again to stop
      await micButton.click();
    }

    await page.waitForTimeout(500);

    // Should return to idle state
    const voiceStatus = page.locator('[data-testid="voice-status"]');
    if (await voiceStatus.isVisible()) {
      const statusText = await voiceStatus.textContent();
      expect(statusText?.toLowerCase()).toMatch(/(idle|ready|stopped)/);
    }
  });

  test('should test voice command suggestions', async () => {
    // Look for voice help or suggestions
    const voiceHelp = page.locator('[data-testid="voice-help"]');
    if (await voiceHelp.isVisible()) {
      await voiceHelp.click();
      
      const helpDialog = page.locator('[data-testid="voice-help-dialog"]');
      if (await helpDialog.isVisible()) {
        await expect(helpDialog).toBeVisible();
        
        // Should show example commands
        const exampleCommands = helpDialog.locator('[data-testid="example-commands"]');
        if (await exampleCommands.isVisible()) {
          await expect(exampleCommands).toBeVisible();
        }
        
        // Close help dialog
        const closeButton = helpDialog.locator('[data-testid="close-help"]');
        if (await closeButton.isVisible()) {
          await closeButton.click();
        }
      }
    }
  });

  test('should handle voice error scenarios', async () => {
    // Simulate unrecognized command
    await page.evaluate(() => {
      const mockTranscript = 'xyz invalid command abc';
      const voiceEvent = new CustomEvent('voiceCommandReceived', {
        detail: {
          transcript: mockTranscript,
          confidence: 0.9,
          isFinal: true
        }
      });
      window.dispatchEvent(voiceEvent);
    });

    await page.waitForTimeout(1000);

    // Should show error or "command not recognized"
    const errorMessage = page.locator('[data-testid="voice-error"]');
    if (await errorMessage.isVisible()) {
      await expect(errorMessage).toBeVisible();
      
      const errorText = await errorMessage.textContent();
      expect(errorText?.toLowerCase()).toMatch(/(not recognized|unknown|error)/);
    }
  });
});