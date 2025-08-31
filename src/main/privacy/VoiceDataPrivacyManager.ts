import { EventEmitter } from 'events';
import * as fs from 'fs-extra';
import * as path from 'path';
import { app } from 'electron';
import { DatabaseManager } from '../database/DatabaseManager';

/**
 * Voice Data Privacy Settings
 */
export interface VoicePrivacySettings {
  dataRetentionDays: number;
  localProcessingOnly: boolean;
  enableCloudProcessing: boolean;
  enableRecordingStorage: boolean;
  enableTranscriptStorage: boolean;
  enableAnalyticsStorage: boolean;
  autoDeleteOldRecordings: boolean;
  encryptStoredData: boolean;
  requireExplicitConsent: boolean;
  allowDataExport: boolean;
  allowDataDeletion: boolean;
  consentTimestamp?: string;
  consentVersion: string;
}

/**
 * Voice Recording Consent Status
 */
export interface ConsentStatus {
  granted: boolean;
  timestamp: string;
  version: string;
  scope: 'recording' | 'transcription' | 'analytics' | 'cloud_processing';
  expiresAt?: string;
}

/**
 * Data Processing Location
 */
export type ProcessingLocation = 'local' | 'cloud' | 'hybrid';

/**
 * Voice Data Privacy Manager
 * Handles user consent, data retention, and privacy controls for voice processing
 */
export class VoiceDataPrivacyManager extends EventEmitter {
  private settings: VoicePrivacySettings;
  private consentStatus: Map<string, ConsentStatus> = new Map();
  private privacyConfigPath: string;
  private encryptionKey?: Buffer;

  constructor(private db: DatabaseManager) {
    super();
    this.privacyConfigPath = path.join(app.getPath('userData'), 'privacy-settings.json');
    this.initializeDefaultSettings();
  }

  /**
   * Initialize with default privacy-focused settings
   */
  private initializeDefaultSettings(): void {
    this.settings = {
      dataRetentionDays: 30, // Default 30 days retention
      localProcessingOnly: true, // Default to local processing only
      enableCloudProcessing: false,
      enableRecordingStorage: false, // Don't store recordings by default
      enableTranscriptStorage: true,
      enableAnalyticsStorage: false,
      autoDeleteOldRecordings: true,
      encryptStoredData: true,
      requireExplicitConsent: true,
      allowDataExport: true,
      allowDataDeletion: true,
      consentVersion: '1.0.0'
    };
  }

  /**
   * Initialize privacy manager
   */
  async initialize(): Promise<void> {
    try {
      await this.loadPrivacySettings();
      await this.loadConsentStatus();
      await this.generateEncryptionKey();
      await this.scheduleDataCleanup();
      
      this.emit('privacy_manager_initialized');
    } catch (error) {
      console.error('Failed to initialize privacy manager:', error);
      throw error;
    }
  }

  /**
   * Request user consent for voice data processing
   */
  async requestConsent(
    scope: 'recording' | 'transcription' | 'analytics' | 'cloud_processing',
    purpose: string
  ): Promise<boolean> {
    try {
      // Check if consent is required for this scope
      if (!this.settings.requireExplicitConsent && scope !== 'cloud_processing') {
        return true;
      }

      // Check existing consent
      const existingConsent = this.consentStatus.get(scope);
      if (existingConsent && existingConsent.granted && !this.isConsentExpired(existingConsent)) {
        return true;
      }

      // Request new consent (this would trigger UI dialog in real app)
      const consent = await this.promptUserConsent(scope, purpose);
      
      if (consent) {
        const consentRecord: ConsentStatus = {
          granted: true,
          timestamp: new Date().toISOString(),
          version: this.settings.consentVersion,
          scope,
          expiresAt: this.calculateConsentExpiry()
        };

        this.consentStatus.set(scope, consentRecord);
        await this.saveConsentStatus();
        await this.logConsentEvent(scope, 'granted', purpose);
        
        this.emit('consent_granted', { scope, purpose });
      } else {
        await this.logConsentEvent(scope, 'denied', purpose);
        this.emit('consent_denied', { scope, purpose });
      }

      return consent;
    } catch (error) {
      console.error('Error requesting consent:', error);
      return false;
    }
  }

  /**
   * Check if user has granted consent for specific scope
   */
  hasConsent(scope: 'recording' | 'transcription' | 'analytics' | 'cloud_processing'): boolean {
    const consent = this.consentStatus.get(scope);
    return consent?.granted === true && !this.isConsentExpired(consent);
  }

  /**
   * Revoke consent for specific scope
   */
  async revokeConsent(scope: string): Promise<void> {
    this.consentStatus.delete(scope);
    await this.saveConsentStatus();
    await this.logConsentEvent(scope, 'revoked', 'user_request');
    this.emit('consent_revoked', { scope });
  }

  /**
   * Update privacy settings
   */
  async updateSettings(newSettings: Partial<VoicePrivacySettings>): Promise<void> {
    this.settings = { ...this.settings, ...newSettings };
    await this.savePrivacySettings();
    
    // Apply immediate effects of setting changes
    if (newSettings.localProcessingOnly !== undefined) {
      this.emit('processing_location_changed', 
        newSettings.localProcessingOnly ? 'local' : 'hybrid'
      );
    }

    if (newSettings.dataRetentionDays !== undefined) {
      await this.scheduleDataCleanup();
    }

    this.emit('privacy_settings_updated', this.settings);
  }

  /**
   * Get current privacy settings
   */
  getSettings(): VoicePrivacySettings {
    return { ...this.settings };
  }

  /**
   * Determine appropriate processing location based on settings and consent
   */
  getProcessingLocation(): ProcessingLocation {
    if (this.settings.localProcessingOnly) {
      return 'local';
    }

    if (this.settings.enableCloudProcessing && this.hasConsent('cloud_processing')) {
      return 'hybrid';
    }

    return 'local';
  }

  /**
   * Check if voice data should be stored
   */
  shouldStoreVoiceData(dataType: 'recording' | 'transcript' | 'analytics'): boolean {
    switch (dataType) {
      case 'recording':
        return this.settings.enableRecordingStorage && this.hasConsent('recording');
      case 'transcript':
        return this.settings.enableTranscriptStorage && this.hasConsent('transcription');
      case 'analytics':
        return this.settings.enableAnalyticsStorage && this.hasConsent('analytics');
      default:
        return false;
    }
  }

  /**
   * Securely store voice data with encryption if enabled
   */
  async storeVoiceData(
    dataType: 'recording' | 'transcript' | 'analytics',
    data: any,
    metadata: { userId?: string; sessionId: string; timestamp: string }
  ): Promise<string | null> {
    if (!this.shouldStoreVoiceData(dataType)) {
      return null;
    }

    try {
      const dataId = `${dataType}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      let processedData = data;
      if (this.settings.encryptStoredData && this.encryptionKey) {
        processedData = await this.encryptData(JSON.stringify(data));
      }

      // Store in database with retention information
      await this.db.run(`
        INSERT INTO voice_data_storage (
          id, data_type, data_content, metadata, 
          created_at, expires_at, encrypted
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        dataId,
        dataType,
        typeof processedData === 'string' ? processedData : JSON.stringify(processedData),
        JSON.stringify(metadata),
        metadata.timestamp,
        this.calculateDataExpiry(),
        this.settings.encryptStoredData
      ]);

      this.emit('voice_data_stored', { dataId, dataType, metadata });
      return dataId;
    } catch (error) {
      console.error('Error storing voice data:', error);
      return null;
    }
  }

  /**
   * Export user's voice data
   */
  async exportUserData(userId?: string): Promise<{
    settings: VoicePrivacySettings;
    consent: ConsentStatus[];
    voiceInteractions: any[];
    storedData: any[];
  }> {
    if (!this.settings.allowDataExport) {
      throw new Error('Data export is not allowed by current privacy settings');
    }

    try {
      // Get voice interactions
      const voiceInteractions = await this.db.all(`
        SELECT * FROM voice_interactions 
        WHERE user_id = ? OR user_id IS NULL
        ORDER BY timestamp DESC
      `, [userId || 'default']);

      // Get stored voice data
      const storedData = await this.db.all(`
        SELECT id, data_type, metadata, created_at 
        FROM voice_data_storage
        WHERE JSON_EXTRACT(metadata, '$.userId') = ? OR JSON_EXTRACT(metadata, '$.userId') IS NULL
      `, [userId || 'default']);

      return {
        settings: this.settings,
        consent: Array.from(this.consentStatus.values()),
        voiceInteractions,
        storedData
      };
    } catch (error) {
      console.error('Error exporting user data:', error);
      throw error;
    }
  }

  /**
   * Delete all user voice data
   */
  async deleteUserData(userId?: string): Promise<void> {
    if (!this.settings.allowDataDeletion) {
      throw new Error('Data deletion is not allowed by current privacy settings');
    }

    try {
      // Delete voice interactions
      await this.db.run(`
        DELETE FROM voice_interactions 
        WHERE user_id = ? OR user_id IS NULL
      `, [userId || 'default']);

      // Delete stored voice data
      await this.db.run(`
        DELETE FROM voice_data_storage
        WHERE JSON_EXTRACT(metadata, '$.userId') = ? OR JSON_EXTRACT(metadata, '$.userId') IS NULL
      `, [userId || 'default']);

      // Clear consent status
      this.consentStatus.clear();
      await this.saveConsentStatus();

      await this.logPrivacyEvent('data_deletion', { userId, timestamp: new Date().toISOString() });
      this.emit('user_data_deleted', { userId });
    } catch (error) {
      console.error('Error deleting user data:', error);
      throw error;
    }
  }

  /**
   * Perform automated data cleanup based on retention settings
   */
  async performDataCleanup(): Promise<void> {
    if (!this.settings.autoDeleteOldRecordings) {
      return;
    }

    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - this.settings.dataRetentionDays);

      // Delete old voice interactions
      const deletedInteractions = await this.db.run(`
        DELETE FROM voice_interactions 
        WHERE timestamp < ?
      `, [cutoffDate.toISOString()]);

      // Delete old stored voice data
      const deletedData = await this.db.run(`
        DELETE FROM voice_data_storage 
        WHERE expires_at < ?
      `, [new Date().toISOString()]);

      await this.logPrivacyEvent('automated_cleanup', {
        cutoffDate: cutoffDate.toISOString(),
        deletedInteractions: deletedInteractions.changes,
        deletedData: deletedData.changes
      });

      this.emit('data_cleanup_completed', {
        deletedInteractions: deletedInteractions.changes,
        deletedData: deletedData.changes
      });
    } catch (error) {
      console.error('Error during data cleanup:', error);
    }
  }

  /**
   * Get privacy compliance status
   */
  async getComplianceStatus(): Promise<{
    gdprCompliant: boolean;
    ccpaCompliant: boolean;
    dataRetentionCompliant: boolean;
    consentValid: boolean;
    issues: string[];
  }> {
    const issues: string[] = [];
    
    // Check GDPR compliance
    const gdprCompliant = this.settings.allowDataExport && 
                         this.settings.allowDataDeletion && 
                         this.settings.requireExplicitConsent;
    if (!gdprCompliant) {
      issues.push('GDPR compliance requires data export, deletion, and explicit consent');
    }

    // Check data retention compliance
    const dataRetentionCompliant = this.settings.autoDeleteOldRecordings && 
                                  this.settings.dataRetentionDays <= 365;
    if (!dataRetentionCompliant) {
      issues.push('Data retention period exceeds recommended limits');
    }

    // Check consent validity
    const consentValid = Array.from(this.consentStatus.values())
      .every(consent => !this.isConsentExpired(consent));
    if (!consentValid) {
      issues.push('Some consent records have expired');
    }

    return {
      gdprCompliant,
      ccpaCompliant: gdprCompliant, // CCPA requirements overlap with GDPR
      dataRetentionCompliant,
      consentValid,
      issues
    };
  }

  // Private helper methods

  private async promptUserConsent(scope: string, purpose: string): Promise<boolean> {
    // In a real application, this would show a UI dialog
    // For now, return true to simulate granted consent
    return true;
  }

  private isConsentExpired(consent: ConsentStatus): boolean {
    if (!consent.expiresAt) return false;
    return new Date(consent.expiresAt) < new Date();
  }

  private calculateConsentExpiry(): string {
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + 1); // 1 year expiry
    return expiry.toISOString();
  }

  private calculateDataExpiry(): string {
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + this.settings.dataRetentionDays);
    return expiry.toISOString();
  }

  private async generateEncryptionKey(): Promise<void> {
    if (this.settings.encryptStoredData) {
      // Generate a simple encryption key (in production, use proper key management)
      this.encryptionKey = Buffer.from('encryption-key-placeholder', 'utf8');
    }
  }

  private async encryptData(data: string): Promise<string> {
    // Placeholder encryption (use proper encryption in production)
    return Buffer.from(data).toString('base64');
  }

  private async scheduleDataCleanup(): Promise<void> {
    // Schedule daily cleanup
    setInterval(() => {
      this.performDataCleanup();
    }, 24 * 60 * 60 * 1000); // 24 hours
  }

  private async loadPrivacySettings(): Promise<void> {
    try {
      if (await fs.pathExists(this.privacyConfigPath)) {
        const savedSettings = await fs.readJson(this.privacyConfigPath);
        this.settings = { ...this.settings, ...savedSettings };
      }
    } catch (error) {
      console.error('Error loading privacy settings:', error);
    }
  }

  private async savePrivacySettings(): Promise<void> {
    try {
      await fs.writeJson(this.privacyConfigPath, this.settings, { spaces: 2 });
    } catch (error) {
      console.error('Error saving privacy settings:', error);
    }
  }

  private async loadConsentStatus(): Promise<void> {
    try {
      const consentRecords = await this.db.all(`
        SELECT scope, granted, timestamp, version, expires_at 
        FROM user_consent 
        ORDER BY timestamp DESC
      `);

      for (const record of consentRecords) {
        this.consentStatus.set(record.scope, {
          granted: record.granted === 1,
          timestamp: record.timestamp,
          version: record.version,
          scope: record.scope,
          expiresAt: record.expires_at
        });
      }
    } catch (error) {
      console.error('Error loading consent status:', error);
    }
  }

  private async saveConsentStatus(): Promise<void> {
    try {
      // Clear existing consent records
      await this.db.run('DELETE FROM user_consent');

      // Save current consent status
      for (const [scope, consent] of this.consentStatus) {
        await this.db.run(`
          INSERT INTO user_consent (scope, granted, timestamp, version, expires_at)
          VALUES (?, ?, ?, ?, ?)
        `, [scope, consent.granted ? 1 : 0, consent.timestamp, consent.version, consent.expiresAt]);
      }
    } catch (error) {
      console.error('Error saving consent status:', error);
    }
  }

  private async logConsentEvent(scope: string, action: string, purpose: string): Promise<void> {
    try {
      await this.db.run(`
        INSERT INTO privacy_audit_log (event_type, scope, action, purpose, timestamp)
        VALUES (?, ?, ?, ?, ?)
      `, ['consent', scope, action, purpose, new Date().toISOString()]);
    } catch (error) {
      console.error('Error logging consent event:', error);
    }
  }

  private async logPrivacyEvent(eventType: string, data: any): Promise<void> {
    try {
      await this.db.run(`
        INSERT INTO privacy_audit_log (event_type, data, timestamp)
        VALUES (?, ?, ?)
      `, [eventType, JSON.stringify(data), new Date().toISOString()]);
    } catch (error) {
      console.error('Error logging privacy event:', error);
    }
  }
}