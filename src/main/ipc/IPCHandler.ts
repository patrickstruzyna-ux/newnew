import { ipcMain } from 'electron';
import { ipcMain } from 'electron';
import { DatabaseManager } from '../database/DatabaseManager';
import { FileScanner } from '../scanner/FileScanner';
import { ContentAnalyzer } from '../analyzer/ContentAnalyzer';
import { SpeechRecognitionService } from '../voice/SpeechRecognitionService';
import { NaturalLanguageProcessor } from '../voice/NaturalLanguageProcessor';
import { ProjectMatcher } from '../context/ProjectMatcher';
import { ConfigManager } from '../config/ConfigManager';
import { VoiceDataPrivacyManager } from '../privacy/VoiceDataPrivacyManager';
import { LocalVoiceProcessingService } from '../privacy/LocalVoiceProcessingService';

/**
 * IPC Handler
 * Manages Inter-Process Communication between main and renderer processes
 */
export class IPCHandler {
  constructor(
    private db: DatabaseManager,
    private scanner: FileScanner,
    private analyzer: ContentAnalyzer,
    private speechService: SpeechRecognitionService,
    private nlpProcessor: NaturalLanguageProcessor,
    private projectMatcher: ProjectMatcher,
    private configManager: ConfigManager,
    private privacyManager: VoiceDataPrivacyManager,
    private localVoiceService: LocalVoiceProcessingService
  ) {}

  /**
   * Register all IPC handlers
   */
  registerHandlers(): void {
    this.registerProjectHandlers();
    this.registerFileHandlers();
    this.registerVoiceHandlers();
    this.registerConfigHandlers();
    this.registerPrivacyHandlers();
    this.registerPerformanceHandlers();
  }

  /**
   * Register project-related IPC handlers
   */
  private registerProjectHandlers(): void {
    ipcMain.handle('project:scan-directory', async (event, path: string, options?: any) => {
      try {
        return await this.scanner.scanDirectory(path, options);
      } catch (error) {
        console.error('Error scanning directory:', error);
        throw error;
      }
    });

    ipcMain.handle('project:get-all', async () => {
      try {
        return await this.db.all('SELECT * FROM projects WHERE active = 1 ORDER BY last_modified DESC');
      } catch (error) {
        console.error('Error getting projects:', error);
        throw error;
      }
    });

    ipcMain.handle('project:get-by-id', async (event, id: number) => {
      try {
        return await this.db.get('SELECT * FROM projects WHERE id = ?', [id]);
      } catch (error) {
        console.error('Error getting project:', error);
        throw error;
      }
    });

    ipcMain.handle('project:update', async (event, id: number, updates: any) => {
      try {
        const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
        const values = [...Object.values(updates), id];
        await this.db.run(`UPDATE projects SET ${setClause} WHERE id = ?`, values);
      } catch (error) {
        console.error('Error updating project:', error);
        throw error;
      }
    });

    ipcMain.handle('project:delete', async (event, id: number) => {
      try {
        await this.db.run('UPDATE projects SET active = 0 WHERE id = ?', [id]);
      } catch (error) {
        console.error('Error deleting project:', error);
        throw error;
      }
    });
  }

  /**
   * Register file-related IPC handlers
   */
  private registerFileHandlers(): void {
    ipcMain.handle('file:analyze', async (event, filePath: string) => {
      try {
        return await this.analyzer.analyzeFile(filePath);
      } catch (error) {
        console.error('Error analyzing file:', error);
        throw error;
      }
    });

    ipcMain.handle('file:search', async (event, criteria: any) => {
      try {
        // Implementation would search files based on criteria
        return [];
      } catch (error) {
        console.error('Error searching files:', error);
        throw error;
      }
    });

    ipcMain.handle('file:get-content', async (event, filePath: string) => {
      try {
        const fs = require('fs-extra');
        return await fs.readFile(filePath, 'utf8');
      } catch (error) {
        console.error('Error reading file:', error);
        throw error;
      }
    });

    ipcMain.handle('file:watch', async (event, filePath: string) => {
      try {
        this.scanner.startWatching(filePath);
      } catch (error) {
        console.error('Error watching file:', error);
        throw error;
      }
    });

    ipcMain.handle('file:unwatch', async (event, filePath: string) => {
      try {
        this.scanner.stopWatching(filePath);
      } catch (error) {
        console.error('Error unwatching file:', error);
        throw error;
      }
    });
  }

  /**
   * Register voice-related IPC handlers
   */
  private registerVoiceHandlers(): void {
    ipcMain.handle('voice:start-listening', async (event, options?: any) => {
      try {
        await this.speechService.startListening(options);
      } catch (error) {
        console.error('Error starting voice listening:', error);
        throw error;
      }
    });

    ipcMain.handle('voice:stop-listening', async () => {
      try {
        await this.speechService.stopListening();
      } catch (error) {
        console.error('Error stopping voice listening:', error);
        throw error;
      }
    });

    ipcMain.handle('voice:process-command', async (event, transcript: string) => {
      try {
        const nlpResult = await this.nlpProcessor.processText(transcript);
        return nlpResult;
      } catch (error) {
        console.error('Error processing voice command:', error);
        throw error;
      }
    });

    ipcMain.handle('voice:get-settings', async () => {
      try {
        return await this.configManager.getVoiceSettings();
      } catch (error) {
        console.error('Error getting voice settings:', error);
        throw error;
      }
    });

    ipcMain.handle('voice:update-settings', async (event, settings: any) => {
      try {
        await this.configManager.updateVoiceSettings(settings);
      } catch (error) {
        console.error('Error updating voice settings:', error);
        throw error;
      }
    });
  }

  /**
   * Register configuration IPC handlers
   */
  private registerConfigHandlers(): void {
    ipcMain.handle('config:get', async () => {
      try {
        return await this.configManager.loadConfig();
      } catch (error) {
        console.error('Error getting config:', error);
        throw error;
      }
    });

    ipcMain.handle('config:update', async (event, updates: any) => {
      try {
        await this.configManager.updateConfig(updates);
      } catch (error) {
        console.error('Error updating config:', error);
        throw error;
      }
    });

    ipcMain.handle('config:reset', async () => {
      try {
        await this.configManager.resetToDefaults();
      } catch (error) {
        console.error('Error resetting config:', error);
        throw error;
      }
    });
  }

  /**
   * Register privacy-related IPC handlers
   */
  private registerPrivacyHandlers(): void {
    ipcMain.handle('privacy:get-settings', async () => {
      try {
        return this.privacyManager.getSettings();
      } catch (error) {
        console.error('Error getting privacy settings:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:update-settings', async (event, settings: any) => {
      try {
        await this.privacyManager.updateSettings(settings);
      } catch (error) {
        console.error('Error updating privacy settings:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:request-consent', async (event, scope: string, purpose: string) => {
      try {
        return await this.privacyManager.requestConsent(scope, purpose);
      } catch (error) {
        console.error('Error requesting consent:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:grant-consent', async (event, scope: string) => {
      try {
        return await this.privacyManager.requestConsent(scope, 'User granted consent');
      } catch (error) {
        console.error('Error granting consent:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:revoke-consent', async (event, scope: string) => {
      try {
        await this.privacyManager.revokeConsent(scope);
      } catch (error) {
        console.error('Error revoking consent:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:get-consent-status', async () => {
      try {
        return {
          recording: this.privacyManager.hasConsent('recording'),
          transcription: this.privacyManager.hasConsent('transcription'),
          analytics: this.privacyManager.hasConsent('analytics'),
          cloudProcessing: this.privacyManager.hasConsent('cloud_processing'),
          lastUpdated: new Date().toISOString()
        };
      } catch (error) {
        console.error('Error getting consent status:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:get-compliance-status', async () => {
      try {
        return await this.privacyManager.getComplianceStatus();
      } catch (error) {
        console.error('Error getting compliance status:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:export-data', async () => {
      try {
        return await this.privacyManager.exportUserData();
      } catch (error) {
        console.error('Error exporting data:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:delete-data', async () => {
      try {
        await this.privacyManager.deleteUserData();
      } catch (error) {
        console.error('Error deleting data:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:cleanup-data', async () => {
      try {
        await this.privacyManager.performDataCleanup();
      } catch (error) {
        console.error('Error cleaning up data:', error);
        throw error;
      }
    });

    ipcMain.handle('privacy:get-voice-data-stats', async () => {
      try {
        // Return mock stats for now
        return {
          storedRecordings: 0,
          storedTranscripts: 0,
          totalSize: 0,
          oldestRecord: null
        };
      } catch (error) {
        console.error('Error getting voice data stats:', error);
        throw error;
      }
    });
  }

  /**
   * Register performance-related IPC handlers
   */
  private registerPerformanceHandlers(): void {
    ipcMain.handle('performance:get-memory-usage', async () => {
      try {
        return process.memoryUsage();
      } catch (error) {
        console.error('Error getting memory usage:', error);
        throw error;
      }
    });

    ipcMain.handle('performance:optimize-memory', async () => {
      try {
        if (global.gc) {
          global.gc();
        }
        return {
          success: true,
          timestamp: new Date().toISOString(),
          memoryAfter: process.memoryUsage()
        };
      } catch (error) {
        console.error('Error optimizing memory:', error);
        throw error;
      }
    });

    ipcMain.handle('performance:get-metrics', async () => {
      try {
        return {
          memory: process.memoryUsage(),
          cpu: process.cpuUsage(),
          uptime: process.uptime(),
          platform: process.platform,
          version: process.version
        };
      } catch (error) {
        console.error('Error getting performance metrics:', error);
        throw error;
      }
    });
  }
}