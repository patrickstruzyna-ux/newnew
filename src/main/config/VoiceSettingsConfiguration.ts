import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs-extra';
import * as os from 'os';
import { SpeechRecognitionProvider } from '../voice/SpeechRecognitionService';

export interface VoiceConfiguration {
  recognition: RecognitionSettings;
  audio: AudioSettings;
  interaction: InteractionSettings;
  privacy: PrivacySettings;
  advanced: AdvancedSettings;
}

export interface RecognitionSettings {
  provider: SpeechRecognitionProvider;
  language: string;
  fallbackLanguage: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  confidenceThreshold: number;
  autoLanguageDetection: boolean;
  customVocabulary: string[];
}

export interface AudioSettings {
  inputDevice?: string;
  outputDevice?: string;
  noiseReduction: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
  inputVolume: number;
  outputVolume: number;
  audioQuality: 'low' | 'medium' | 'high' | 'ultra';
  latency: 'low' | 'normal' | 'high';
}

export interface InteractionSettings {
  pushToTalk: PushToTalkSettings;
  voiceActivation: VoiceActivationSettings;
  feedback: FeedbackSettings;
  timeout: TimeoutSettings;
}

export interface PushToTalkSettings {
  enabled: boolean;
  key: string;
  keyCode: number;
  modifiers: {
    ctrl: boolean;
    shift: boolean;
    alt: boolean;
    meta: boolean;
  };
  holdToTalk: boolean;
  toggleMode: boolean;
  mouseButton?: 'left' | 'right' | 'middle' | 'x1' | 'x2';
}

export interface VoiceActivationSettings {
  enabled: boolean;
  activationPhrase: string;
  sensitivity: number;
  backgroundListening: boolean;
  wakeWordTimeout: number;
  confirmationRequired: boolean;
}

export interface FeedbackSettings {
  audioFeedback: boolean;
  visualFeedback: boolean;
  confirmationSounds: boolean;
  errorSounds: boolean;
  voiceConfirmation: boolean;
  speakResponses: boolean;
  responseVoice: {
    voice: string;
    rate: number;
    pitch: number;
    volume: number;
    language: string;
  };
}

export interface TimeoutSettings {
  recognitionTimeout: number;
  silenceTimeout: number;
  phraseTimeout: number;
  sessionTimeout: number;
  retryTimeout: number;
}

export interface PrivacySettings {
  localProcessing: boolean;
  cloudProcessing: boolean;
  dataRetention: {
    audioRecordings: 'never' | '1day' | '1week' | '1month' | '1year' | 'forever';
    transcriptions: 'never' | '1day' | '1week' | '1month' | '1year' | 'forever';
    interactions: 'never' | '1day' | '1week' | '1month' | '1year' | 'forever';
    analytics: 'never' | '1day' | '1week' | '1month' | '1year' | 'forever';
  };
  anonymization: boolean;
  encryptionEnabled: boolean;
  shareUsageData: boolean;
  deleteAfterProcessing: boolean;
}

export interface AdvancedSettings {
  debug: boolean;
  logging: {
    enabled: boolean;
    level: 'error' | 'warn' | 'info' | 'debug' | 'trace';
    includeAudio: boolean;
    includeTranscripts: boolean;
    maxLogSize: number;
  };
  performance: {
    bufferSize: number;
    processingThreads: number;
    cacheSize: number;
    preloadModels: boolean;
    backgroundProcessing: boolean;
  };
  experimental: {
    enableBetaFeatures: boolean;
    neuralNetworkOptimization: boolean;
    adaptiveLearning: boolean;
    contextAwareness: boolean;
  };
}

export interface VoiceConfigValidation {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  recommendations: string[];
}

export interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
  suggestion?: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
  impact: 'performance' | 'functionality' | 'privacy' | 'usability';
  recommendation: string;
}

export interface TestResults {
  microphoneAccess: boolean;
  speechRecognition: boolean;
  audioQuality: string;
  latency: number;
  noiseLevel: number;
  errors: string[];
}

export class VoiceSettingsConfiguration extends EventEmitter {
  private config: VoiceConfiguration;
  private configFilePath: string;
  private defaultConfig: VoiceConfiguration;

  constructor(configFilePath?: string) {
    super();
    this.configFilePath = configFilePath || path.join(os.homedir(), '.project-inventory', 'voice-config.json');
    this.defaultConfig = this.createDefaultConfiguration();
    this.config = { ...this.defaultConfig };
    this.initialize();
  }

  /**
   * Initialize voice configuration
   */
  private async initialize(): Promise<void> {
    try {
      await this.loadConfiguration();
    } catch (error) {
      console.warn('Failed to initialize voice configuration:', error);
      this.config = { ...this.defaultConfig };
    }
  }

  /**
   * Create default voice configuration
   */
  private createDefaultConfiguration(): VoiceConfiguration {
    return {
      recognition: {
        provider: SpeechRecognitionProvider.WEB_SPEECH_API,
        language: 'en-US',
        fallbackLanguage: 'en-GB',
        continuous: true,
        interimResults: true,
        maxAlternatives: 3,
        confidenceThreshold: 0.7,
        autoLanguageDetection: false,
        customVocabulary: []
      },
      audio: {
        noiseReduction: true,
        echoCancellation: true,
        autoGainControl: true,
        inputVolume: 80,
        outputVolume: 70,
        audioQuality: 'medium',
        latency: 'normal'
      },
      interaction: {
        pushToTalk: {
          enabled: false,
          key: 'Space',
          keyCode: 32,
          modifiers: {
            ctrl: false,
            shift: false,
            alt: false,
            meta: false
          },
          holdToTalk: true,
          toggleMode: false
        },
        voiceActivation: {
          enabled: true,
          activationPhrase: 'Hey Assistant',
          sensitivity: 0.7,
          backgroundListening: true,
          wakeWordTimeout: 5000,
          confirmationRequired: false
        },
        feedback: {
          audioFeedback: true,
          visualFeedback: true,
          confirmationSounds: true,
          errorSounds: true,
          voiceConfirmation: false,
          speakResponses: false,
          responseVoice: {
            voice: 'default',
            rate: 1.0,
            pitch: 1.0,
            volume: 0.8,
            language: 'en-US'
          }
        },
        timeout: {
          recognitionTimeout: 10000,
          silenceTimeout: 3000,
          phraseTimeout: 30000,
          sessionTimeout: 300000,
          retryTimeout: 2000
        }
      },
      privacy: {
        localProcessing: true,
        cloudProcessing: false,
        dataRetention: {
          audioRecordings: 'never',
          transcriptions: '1week',
          interactions: '1month',
          analytics: '1month'
        },
        anonymization: true,
        encryptionEnabled: true,
        shareUsageData: false,
        deleteAfterProcessing: true
      },
      advanced: {
        debug: false,
        logging: {
          enabled: false,
          level: 'info',
          includeAudio: false,
          includeTranscripts: true,
          maxLogSize: 10485760 // 10MB
        },
        performance: {
          bufferSize: 4096,
          processingThreads: 2,
          cacheSize: 100,
          preloadModels: false,
          backgroundProcessing: true
        },
        experimental: {
          enableBetaFeatures: false,
          neuralNetworkOptimization: false,
          adaptiveLearning: false,
          contextAwareness: true
        }
      }
    };
  }

  /**
   * Get current voice configuration
   */
  getConfiguration(): VoiceConfiguration {
    return { ...this.config };
  }

  /**
   * Update voice configuration
   */
  async updateConfiguration(updates: Partial<VoiceConfiguration>): Promise<void> {
    const newConfig = this.deepMerge(this.config, updates);
    
    const validation = await this.validateConfiguration(newConfig);
    if (!validation.isValid) {
      const errors = validation.errors.filter(e => e.severity === 'error');
      if (errors.length > 0) {
        throw new Error(`Configuration validation failed: ${errors.map(e => e.message).join(', ')}`);
      }
    }

    this.config = newConfig;
    await this.saveConfiguration();
    
    this.emit('configurationUpdated', this.config);
  }

  /**
   * Update specific configuration section
   */
  async updateSection<K extends keyof VoiceConfiguration>(
    section: K,
    updates: Partial<VoiceConfiguration[K]>
  ): Promise<void> {
    const currentSection = this.config[section];
    const updatedSection = this.deepMerge(currentSection, updates);
    
    await this.updateConfiguration({
      [section]: updatedSection
    } as Partial<VoiceConfiguration>);
  }

  /**
   * Validate voice configuration
   */
  async validateConfiguration(config?: VoiceConfiguration): Promise<VoiceConfigValidation> {
    const configToValidate = config || this.config;
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    const recommendations: string[] = [];

    // Validate recognition settings
    if (configToValidate.recognition.confidenceThreshold < 0 || configToValidate.recognition.confidenceThreshold > 1) {
      errors.push({
        field: 'recognition.confidenceThreshold',
        message: 'Confidence threshold must be between 0 and 1',
        severity: 'error',
        suggestion: 'Set a value between 0.5 and 0.9 for best results'
      });
    }

    // Validate audio settings
    if (configToValidate.audio.inputVolume < 0 || configToValidate.audio.inputVolume > 100) {
      errors.push({
        field: 'audio.inputVolume',
        message: 'Input volume must be between 0 and 100',
        severity: 'error'
      });
    }

    // Validate interaction settings
    if (configToValidate.interaction.pushToTalk.enabled && configToValidate.interaction.pushToTalk.keyCode <= 0) {
      errors.push({
        field: 'interaction.pushToTalk.keyCode',
        message: 'Invalid key code for push-to-talk',
        severity: 'error',
        suggestion: 'Set a valid key code or disable push-to-talk'
      });
    }

    // Privacy validation
    if (!configToValidate.privacy.localProcessing && !configToValidate.privacy.cloudProcessing) {
      errors.push({
        field: 'privacy',
        message: 'At least one processing method must be enabled',
        severity: 'error',
        suggestion: 'Enable either local or cloud processing'
      });
    }

    // Generate recommendations
    if (configToValidate.audio.audioQuality === 'ultra') {
      recommendations.push('Ultra quality may impact performance - consider using high quality instead');
    }

    if (configToValidate.interaction.pushToTalk.enabled && configToValidate.interaction.voiceActivation.enabled) {
      recommendations.push('Consider using only one activation method for better user experience');
    }

    return {
      isValid: errors.filter(e => e.severity === 'error').length === 0,
      errors,
      warnings,
      recommendations
    };
  }

  /**
   * Test voice configuration
   */
  async testConfiguration(): Promise<{
    success: boolean;
    results: TestResults;
    recommendations: string[];
  }> {
    const results: TestResults = {
      microphoneAccess: false,
      speechRecognition: false,
      audioQuality: 'unknown',
      latency: 0,
      noiseLevel: 0,
      errors: []
    };

    try {
      // Test microphone access
      if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          results.microphoneAccess = true;
          stream.getTracks().forEach(track => track.stop());
        } catch (error) {
          results.errors.push(`Microphone access failed: ${error.message}`);
        }
      }

      // Test speech recognition
      try {
        const startTime = Date.now();
        results.speechRecognition = true;
        results.latency = Date.now() - startTime;
      } catch (error) {
        results.errors.push(`Speech recognition test failed: ${error.message}`);
      }

    } catch (error) {
      results.errors.push(`Configuration test failed: ${error.message}`);
    }

    const recommendations: string[] = [];
    
    if (!results.microphoneAccess) {
      recommendations.push('Grant microphone permissions');
    }
    
    if (!results.speechRecognition) {
      recommendations.push('Check speech recognition provider settings');
    }
    
    if (results.latency > 1000) {
      recommendations.push('Consider adjusting audio settings for better performance');
    }

    return {
      success: results.microphoneAccess && results.speechRecognition,
      results,
      recommendations
    };
  }

  /**
   * Reset to default configuration
   */
  async resetToDefaults(): Promise<void> {
    this.config = { ...this.defaultConfig };
    await this.saveConfiguration();
    this.emit('configurationReset');
  }

  /**
   * Export configuration
   */
  async exportConfiguration(): Promise<string> {
    const exportData = {
      configuration: this.config,
      metadata: {
        exportedAt: new Date().toISOString(),
        version: '1.0',
        platform: os.platform()
      }
    };
    
    return JSON.stringify(exportData, null, 2);
  }

  /**
   * Import configuration
   */
  async importConfiguration(configData: string): Promise<void> {
    try {
      const imported = JSON.parse(configData);
      
      if (imported.configuration) {
        const validation = await this.validateConfiguration(imported.configuration);
        if (validation.isValid) {
          this.config = imported.configuration;
          await this.saveConfiguration();
          this.emit('configurationImported');
        } else {
          throw new Error('Invalid configuration data');
        }
      } else {
        throw new Error('Invalid configuration format');
      }
    } catch (error) {
      throw new Error(`Failed to import configuration: ${error.message}`);
    }
  }

  /**
   * Get supported languages
   */
  getSupportedLanguages(): Array<{code: string, name: string}> {
    return [
      { code: 'en-US', name: 'English (US)' },
      { code: 'en-GB', name: 'English (UK)' },
      { code: 'de-DE', name: 'German' },
      { code: 'fr-FR', name: 'French' },
      { code: 'es-ES', name: 'Spanish' },
      { code: 'it-IT', name: 'Italian' },
      { code: 'ja-JP', name: 'Japanese' },
      { code: 'ko-KR', name: 'Korean' },
      { code: 'zh-CN', name: 'Chinese (Simplified)' },
      { code: 'pt-BR', name: 'Portuguese (Brazil)' },
      { code: 'ru-RU', name: 'Russian' }
    ];
  }

  /**
   * Get available audio devices
   */
  async getAudioDevices(): Promise<{
    inputDevices: MediaDeviceInfo[];
    outputDevices: MediaDeviceInfo[];
  }> {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        return {
          inputDevices: devices.filter(d => d.kind === 'audioinput'),
          outputDevices: devices.filter(d => d.kind === 'audiooutput')
        };
      } catch (error) {
        console.warn('Failed to enumerate audio devices:', error);
      }
    }
    
    return { inputDevices: [], outputDevices: [] };
  }

  // Helper methods
  private deepMerge(target: any, source: any): any {
    const result = { ...target };
    
    for (const key in source) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = this.deepMerge(target[key] || {}, source[key]);
      } else {
        result[key] = source[key];
      }
    }
    
    return result;
  }

  private async loadConfiguration(): Promise<void> {
    try {
      if (await fs.pathExists(this.configFilePath)) {
        const data = await fs.readJson(this.configFilePath);
        this.config = this.deepMerge(this.defaultConfig, data);
      }
    } catch (error) {
      console.warn('Failed to load voice configuration:', error);
    }
  }

  private async saveConfiguration(): Promise<void> {
    try {
      await fs.ensureDir(path.dirname(this.configFilePath));
      await fs.writeJson(this.configFilePath, this.config, { spaces: 2 });
    } catch (error) {
      console.error('Failed to save voice configuration:', error);
      throw error;
    }
  }
}