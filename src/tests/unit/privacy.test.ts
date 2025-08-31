import { VoiceDataPrivacyManager, VoicePrivacySettings, ConsentStatus } from '../../main/privacy/VoiceDataPrivacyManager';
import { DatabaseConnection } from '../../main/database/DatabaseConnection';
import { jest } from '@jest/globals';

// Setup test environment
import '../../test/setupTests';

// Mock dependencies
jest.mock('electron', () => ({
  app: {
    getPath: jest.fn().mockReturnValue('/test/path')
  }
}));

jest.mock('fs-extra', () => ({
  pathExists: jest.fn(),
  writeJson: jest.fn(),
  readJson: jest.fn(),
  ensureDir: jest.fn()
}));

describe('VoiceDataPrivacyManager', () => {
  let privacyManager: VoiceDataPrivacyManager;
  let mockDb: jest.Mocked<DatabaseConnection>;

  beforeEach(() => {
    // Create mock database
    mockDb = {
      run: jest.fn().mockResolvedValue({ changes: 1 }),
      get: jest.fn().mockResolvedValue({}),
      all: jest.fn().mockResolvedValue([]),
      close: jest.fn().mockResolvedValue(undefined)
    } as any;

    privacyManager = new VoiceDataPrivacyManager(mockDb);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Initialization', () => {
    test('should initialize with default privacy-focused settings', async () => {
      await privacyManager.initialize();
      
      const settings = privacyManager.getSettings();
      
      expect(settings.localProcessingOnly).toBe(true);
      expect(settings.enableCloudProcessing).toBe(false);
      expect(settings.enableRecordingStorage).toBe(false);
      expect(settings.requireExplicitConsent).toBe(true);
      expect(settings.encryptStoredData).toBe(true);
      expect(settings.dataRetentionDays).toBe(30);
    });

    test('should emit initialization event', async () => {
      const initSpy = jest.fn();
      privacyManager.on('privacy_manager_initialized', initSpy);
      
      await privacyManager.initialize();
      
      expect(initSpy).toHaveBeenCalled();
    });
  });

  describe('Consent Management', () => {
    beforeEach(async () => {
      await privacyManager.initialize();
    });

    test('should request consent for recording', async () => {
      const result = await privacyManager.requestConsent('recording', 'voice command processing');
      
      expect(result).toBe(true);
      expect(privacyManager.hasConsent('recording')).toBe(true);
    });

    test('should request consent for transcription', async () => {
      const result = await privacyManager.requestConsent('transcription', 'command analysis');
      
      expect(result).toBe(true);
      expect(privacyManager.hasConsent('transcription')).toBe(true);
    });

    test('should revoke consent', async () => {
      await privacyManager.requestConsent('recording', 'test');
      expect(privacyManager.hasConsent('recording')).toBe(true);
      
      await privacyManager.revokeConsent('recording');
      expect(privacyManager.hasConsent('recording')).toBe(false);
    });
  });

  describe('Settings Management', () => {
    beforeEach(async () => {
      await privacyManager.initialize();
    });

    test('should update privacy settings', async () => {
      const newSettings: Partial<VoicePrivacySettings> = {
        dataRetentionDays: 7,
        localProcessingOnly: false,
        enableCloudProcessing: true
      };
      
      await privacyManager.updateSettings(newSettings);
      
      const settings = privacyManager.getSettings();
      expect(settings.dataRetentionDays).toBe(7);
      expect(settings.localProcessingOnly).toBe(false);
      expect(settings.enableCloudProcessing).toBe(true);
    });

    test('should emit settings updated event', async () => {
      const updateSpy = jest.fn();
      privacyManager.on('privacy_settings_updated', updateSpy);
      
      await privacyManager.updateSettings({ dataRetentionDays: 60 });
      
      expect(updateSpy).toHaveBeenCalled();
    });
  });

  describe('Processing Location Detection', () => {
    beforeEach(async () => {
      await privacyManager.initialize();
    });

    test('should return local for local-only setting', () => {
      const location = privacyManager.getProcessingLocation();
      expect(location).toBe('local');
    });

    test('should return hybrid when cloud enabled with consent', async () => {
      await privacyManager.updateSettings({ 
        localProcessingOnly: false,
        enableCloudProcessing: true 
      });
      await privacyManager.requestConsent('cloud_processing', 'test');
      
      const location = privacyManager.getProcessingLocation();
      expect(location).toBe('hybrid');
    });
  });

  describe('Data Storage Decisions', () => {
    beforeEach(async () => {
      await privacyManager.initialize();
    });

    test('should allow transcript storage with consent', async () => {
      await privacyManager.updateSettings({ enableTranscriptStorage: true });
      await privacyManager.requestConsent('transcription', 'test');
      
      const shouldStore = privacyManager.shouldStoreVoiceData('transcript');
      expect(shouldStore).toBe(true);
    });

    test('should not allow recording storage without consent', () => {
      const shouldStore = privacyManager.shouldStoreVoiceData('recording');
      expect(shouldStore).toBe(false);
    });
  });

  describe('Voice Data Storage', () => {
    beforeEach(async () => {
      await privacyManager.initialize();
    });

    test('should store voice data when allowed', async () => {
      await privacyManager.updateSettings({ enableTranscriptStorage: true });
      await privacyManager.requestConsent('transcription', 'test');
      
      const dataId = await privacyManager.storeVoiceData(
        'transcript',
        { text: 'hello world' },
        { sessionId: 'test-session', timestamp: new Date().toISOString() }
      );
      
      expect(dataId).toBeTruthy();
      expect(mockDb.run).toHaveBeenCalled();
    });

    test('should not store voice data when not allowed', async () => {
      const dataId = await privacyManager.storeVoiceData(
        'recording',
        { audio: 'binary data' },
        { sessionId: 'test-session', timestamp: new Date().toISOString() }
      );
      
      expect(dataId).toBeNull();
    });
  });

  describe('Compliance Status', () => {
    beforeEach(async () => {
      await privacyManager.initialize();
    });

    test('should report GDPR compliance when settings are appropriate', async () => {
      const compliance = await privacyManager.getComplianceStatus();
      
      expect(compliance.gdprCompliant).toBe(true);
      expect(compliance.ccpaCompliant).toBe(true);
      expect(compliance.dataRetentionCompliant).toBe(true);
      expect(compliance.issues).toHaveLength(0);
    });

    test('should report non-compliance when export disabled', async () => {
      await privacyManager.updateSettings({ allowDataExport: false });
      
      const compliance = await privacyManager.getComplianceStatus();
      
      expect(compliance.gdprCompliant).toBe(false);
      expect(compliance.issues.length).toBeGreaterThan(0);
    });
  });

  describe('Error Handling', () => {
    beforeEach(async () => {
      await privacyManager.initialize();
    });

    test('should handle database errors gracefully', async () => {
      mockDb.run.mockRejectedValueOnce(new Error('Database error'));
      
      const result = await privacyManager.storeVoiceData(
        'transcript',
        { text: 'test' },
        { sessionId: 'test', timestamp: new Date().toISOString() }
      );
      
      expect(result).toBeNull();
    });
  });
});