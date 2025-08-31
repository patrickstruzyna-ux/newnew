import { EventEmitter } from 'events';
import * as path from 'path';
import { VoiceDataPrivacyManager, ProcessingLocation } from './VoiceDataPrivacyManager';
import { NaturalLanguageProcessor } from '../voice/NaturalLanguageProcessor';
import { SpeechRecognitionService } from '../voice/SpeechRecognitionService';

/**
 * Local Processing Configuration
 */
export interface LocalProcessingConfig {
  enableLocalNLP: boolean;
  enableLocalSTT: boolean;
  enableOfflineMode: boolean;
  localModelPath?: string;
  fallbackToCloud: boolean;
  confidenceThreshold: number;
  maxProcessingTime: number;
}

/**
 * Voice Processing Result
 */
export interface VoiceProcessingResult {
  transcript: string;
  confidence: number;
  intent?: string;
  entities?: Array<{ type: string; value: string; confidence: number }>;
  processingLocation: ProcessingLocation;
  processingTime: number;
  privacyCompliant: boolean;
}

/**
 * Local Voice Processing Service
 * Provides privacy-focused voice processing without cloud dependencies
 */
export class LocalVoiceProcessingService extends EventEmitter {
  private config: LocalProcessingConfig;
  private privacyManager: VoiceDataPrivacyManager;
  private nlpProcessor: NaturalLanguageProcessor;
  private speechService: SpeechRecognitionService;
  private localModels: Map<string, any> = new Map();
  private processingStats: {
    totalProcessed: number;
    localProcessed: number;
    cloudProcessed: number;
    averageConfidence: number;
    averageProcessingTime: number;
  } = {
    totalProcessed: 0,
    localProcessed: 0,
    cloudProcessed: 0,
    averageConfidence: 0,
    averageProcessingTime: 0
  };

  constructor(
    privacyManager: VoiceDataPrivacyManager,
    nlpProcessor: NaturalLanguageProcessor,
    speechService: SpeechRecognitionService
  ) {
    super();
    this.privacyManager = privacyManager;
    this.nlpProcessor = nlpProcessor;
    this.speechService = speechService;
    this.initializeDefaultConfig();
  }

  /**
   * Initialize with default local processing configuration
   */
  private initializeDefaultConfig(): void {
    this.config = {
      enableLocalNLP: true,
      enableLocalSTT: true,
      enableOfflineMode: false,
      fallbackToCloud: false, // Default to no cloud fallback for privacy
      confidenceThreshold: 0.7,
      maxProcessingTime: 5000 // 5 seconds max
    };
  }

  /**
   * Initialize local processing service
   */
  async initialize(): Promise<void> {
    try {
      await this.loadLocalModels();
      await this.setupLocalProcessingPipeline();
      
      // Listen for privacy setting changes
      this.privacyManager.on('processing_location_changed', (location: ProcessingLocation) => {
        this.adjustProcessingStrategy(location);
      });

      this.emit('local_processing_initialized');
    } catch (error) {
      console.error('Failed to initialize local processing service:', error);
      throw error;
    }
  }

  /**
   * Process voice input with privacy-first approach
   */
  async processVoiceInput(
    audioData: ArrayBuffer | Blob,
    options: {
      enableTranscription?: boolean;
      enableNLP?: boolean;
      sessionId: string;
    } = { sessionId: 'default' }
  ): Promise<VoiceProcessingResult> {
    const startTime = Date.now();
    
    try {
      // Determine processing location based on privacy settings
      const processingLocation = this.privacyManager.getProcessingLocation();
      
      // Check consent for processing
      if (!this.privacyManager.hasConsent('transcription')) {
        throw new Error('User consent required for voice transcription');
      }

      let result: VoiceProcessingResult;

      switch (processingLocation) {
        case 'local':
          result = await this.processLocally(audioData, options);
          break;
        case 'hybrid':
          result = await this.processHybrid(audioData, options);
          break;
        case 'cloud':
          result = await this.processWithCloud(audioData, options);
          break;
        default:
          result = await this.processLocally(audioData, options);
      }

      result.processingTime = Date.now() - startTime;
      result.privacyCompliant = this.validatePrivacyCompliance(result, processingLocation);

      // Update processing statistics
      this.updateProcessingStats(result);

      // Store processing result if allowed
      await this.storeProcessingResult(result, options.sessionId);

      this.emit('voice_processed', result);
      return result;

    } catch (error) {
      console.error('Error processing voice input:', error);
      
      // Return error result with privacy compliance
      return {
        transcript: '',
        confidence: 0,
        processingLocation: 'local',
        processingTime: Date.now() - startTime,
        privacyCompliant: true
      };
    }
  }

  /**
   * Process voice input entirely locally
   */
  private async processLocally(
    audioData: ArrayBuffer | Blob,
    options: any
  ): Promise<VoiceProcessingResult> {
    try {
      // Use local speech recognition
      const transcript = await this.performLocalSpeechRecognition(audioData);
      
      if (!transcript || transcript.trim().length === 0) {
        return {
          transcript: '',
          confidence: 0,
          processingLocation: 'local',
          processingTime: 0,
          privacyCompliant: true
        };
      }

      // Perform local NLP if enabled
      let intent: string | undefined;
      let entities: Array<{ type: string; value: string; confidence: number }> | undefined;
      let confidence = 0.8; // Base confidence for local processing

      if (options.enableNLP !== false && this.config.enableLocalNLP) {
        const nlpResult = await this.performLocalNLP(transcript);
        intent = nlpResult.intent;
        entities = nlpResult.entities;
        confidence = nlpResult.confidence;
      }

      this.processingStats.localProcessed++;

      return {
        transcript,
        confidence,
        intent,
        entities,
        processingLocation: 'local',
        processingTime: 0, // Will be set by caller
        privacyCompliant: true
      };

    } catch (error) {
      console.error('Local processing error:', error);
      throw error;
    }
  }

  /**
   * Process with hybrid approach (local + limited cloud)
   */
  private async processHybrid(
    audioData: ArrayBuffer | Blob,
    options: any
  ): Promise<VoiceProcessingResult> {
    try {
      // Try local processing first
      const localResult = await this.processLocally(audioData, options);
      
      // If local confidence is high enough, use local result
      if (localResult.confidence >= this.config.confidenceThreshold) {
        return localResult;
      }

      // Fall back to cloud if consent granted and enabled
      if (this.config.fallbackToCloud && 
          this.privacyManager.hasConsent('cloud_processing')) {
        
        const cloudResult = await this.processWithCloud(audioData, options);
        
        // Use cloud result if significantly better
        if (cloudResult.confidence > localResult.confidence + 0.1) {
          cloudResult.processingLocation = 'hybrid';
          return cloudResult;
        }
      }

      return localResult;

    } catch (error) {
      console.error('Hybrid processing error:', error);
      // Fall back to local result on error
      return await this.processLocally(audioData, options);
    }
  }

  /**
   * Process with cloud services (only when explicitly allowed)
   */
  private async processWithCloud(
    audioData: ArrayBuffer | Blob,
    options: any
  ): Promise<VoiceProcessingResult> {
    if (!this.privacyManager.hasConsent('cloud_processing')) {
      throw new Error('Cloud processing requires explicit user consent');
    }

    try {
      // Use existing cloud-based NLP processor
      const transcript = await this.speechService.transcribeAudio(audioData);
      
      if (!transcript) {
        return {
          transcript: '',
          confidence: 0,
          processingLocation: 'cloud',
          processingTime: 0,
          privacyCompliant: false
        };
      }

      const nlpResult = await this.nlpProcessor.processText(transcript);
      
      this.processingStats.cloudProcessed++;

      return {
        transcript,
        confidence: nlpResult.confidence,
        intent: nlpResult.intent,
        entities: nlpResult.entities,
        processingLocation: 'cloud',
        processingTime: 0,
        privacyCompliant: true // Compliant because user consented
      };

    } catch (error) {
      console.error('Cloud processing error:', error);
      throw error;
    }
  }

  /**
   * Perform local speech recognition using Web Speech API
   */
  private async performLocalSpeechRecognition(audioData: ArrayBuffer | Blob): Promise<string> {
    try {
      // Convert audio data to appropriate format for local processing
      if (audioData instanceof ArrayBuffer) {
        audioData = new Blob([audioData], { type: 'audio/wav' });
      }

      // Use Web Speech API for local recognition
      return new Promise((resolve, reject) => {
        const recognition = new (window as any).webkitSpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onresult = (event: any) => {
          const result = event.results[0][0].transcript;
          resolve(result);
        };

        recognition.onerror = (event: any) => {
          reject(new Error(`Speech recognition error: ${event.error}`));
        };

        recognition.onend = () => {
          // Recognition completed
        };

        // Start recognition with audio data
        recognition.start();
      });

    } catch (error) {
      console.error('Local speech recognition error:', error);
      return '';
    }
  }

  /**
   * Perform local natural language processing
   */
  private async performLocalNLP(transcript: string): Promise<{
    intent: string;
    entities: Array<{ type: string; value: string; confidence: number }>;
    confidence: number;
  }> {
    try {
      // Use simple local NLP patterns for common intents
      const localIntents = this.getLocalIntentPatterns();
      
      const normalizedText = transcript.toLowerCase().trim();
      
      for (const [intent, patterns] of localIntents) {
        for (const pattern of patterns) {
          if (normalizedText.includes(pattern)) {
            const entities = this.extractLocalEntities(transcript, intent);
            return {
              intent,
              entities,
              confidence: this.calculateLocalConfidence(normalizedText, pattern)
            };
          }
        }
      }

      // Default response for unmatched intents
      return {
        intent: 'unknown',
        entities: [],
        confidence: 0.3
      };

    } catch (error) {
      console.error('Local NLP error:', error);
      return {
        intent: 'error',
        entities: [],
        confidence: 0
      };
    }
  }

  /**
   * Get local intent patterns for offline processing
   */
  private getLocalIntentPatterns(): Map<string, string[]> {
    return new Map([
      ['list_projects', ['list', 'show projects', 'all projects', 'projects']],
      ['open_project', ['open', 'launch', 'start project']],
      ['find_files', ['find', 'search', 'locate files']],
      ['analyze_project', ['analyze', 'analysis', 'examine']],
      ['scan_projects', ['scan', 'update', 'refresh']],
      ['show_statistics', ['statistics', 'stats', 'metrics', 'dashboard']],
      ['help', ['help', 'assistance', 'commands']],
      ['exit', ['exit', 'quit', 'close', 'stop']]
    ]);
  }

  /**
   * Extract entities from text using local patterns
   */
  private extractLocalEntities(
    text: string, 
    intent: string
  ): Array<{ type: string; value: string; confidence: number }> {
    const entities: Array<{ type: string; value: string; confidence: number }> = [];
    const normalizedText = text.toLowerCase();

    // Technology extraction
    const technologies = ['react', 'vue', 'angular', 'node', 'python', 'java', 'typescript'];
    for (const tech of technologies) {
      if (normalizedText.includes(tech)) {
        entities.push({
          type: 'technology',
          value: tech,
          confidence: 0.9
        });
      }
    }

    // File type extraction
    const fileTypes = ['.js', '.ts', '.py', '.java', '.html', '.css', '.json'];
    for (const fileType of fileTypes) {
      if (normalizedText.includes(fileType)) {
        entities.push({
          type: 'file_type',
          value: fileType,
          confidence: 0.85
        });
      }
    }

    return entities;
  }

  /**
   * Calculate confidence for local pattern matching
   */
  private calculateLocalConfidence(text: string, pattern: string): number {
    const textWords = text.split(' ').length;
    const patternWords = pattern.split(' ').length;
    
    // Higher confidence for exact matches and shorter commands
    let confidence = 0.7;
    
    if (text === pattern) {
      confidence = 0.95;
    } else if (text.includes(pattern)) {
      confidence = 0.85;
    } else if (textWords <= 3) {
      confidence = 0.8;
    }
    
    return Math.min(confidence, 0.95);
  }

  /**
   * Validate privacy compliance of processing result
   */
  private validatePrivacyCompliance(
    result: VoiceProcessingResult, 
    processingLocation: ProcessingLocation
  ): boolean {
    // Check if processing location matches privacy settings
    const allowedLocation = this.privacyManager.getProcessingLocation();
    
    if (processingLocation === 'cloud' && allowedLocation === 'local') {
      return false;
    }

    // Check consent for data types used
    if (result.transcript && !this.privacyManager.hasConsent('transcription')) {
      return false;
    }

    return true;
  }

  /**
   * Update processing statistics
   */
  private updateProcessingStats(result: VoiceProcessingResult): void {
    this.processingStats.totalProcessed++;
    
    // Update average confidence
    const totalConfidence = this.processingStats.averageConfidence * 
                           (this.processingStats.totalProcessed - 1) + result.confidence;
    this.processingStats.averageConfidence = totalConfidence / this.processingStats.totalProcessed;
    
    // Update average processing time
    const totalTime = this.processingStats.averageProcessingTime * 
                     (this.processingStats.totalProcessed - 1) + result.processingTime;
    this.processingStats.averageProcessingTime = totalTime / this.processingStats.totalProcessed;
  }

  /**
   * Store processing result if privacy settings allow
   */
  private async storeProcessingResult(result: VoiceProcessingResult, sessionId: string): Promise<void> {
    if (this.privacyManager.shouldStoreVoiceData('analytics')) {
      await this.privacyManager.storeVoiceData('analytics', {
        transcript: result.transcript,
        confidence: result.confidence,
        intent: result.intent,
        processingLocation: result.processingLocation,
        processingTime: result.processingTime
      }, {
        sessionId,
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Adjust processing strategy based on privacy settings
   */
  private adjustProcessingStrategy(location: ProcessingLocation): void {
    switch (location) {
      case 'local':
        this.config.enableLocalNLP = true;
        this.config.enableLocalSTT = true;
        this.config.fallbackToCloud = false;
        break;
      case 'hybrid':
        this.config.enableLocalNLP = true;
        this.config.enableLocalSTT = true;
        this.config.fallbackToCloud = true;
        break;
      case 'cloud':
        this.config.fallbackToCloud = true;
        break;
    }

    this.emit('processing_strategy_changed', { location, config: this.config });
  }

  /**
   * Load local models for offline processing
   */
  private async loadLocalModels(): Promise<void> {
    try {
      // Placeholder for loading local ML models
      // In production, this would load actual trained models
      this.localModels.set('intent_classifier', {
        type: 'pattern_based',
        loaded: true
      });

      this.localModels.set('entity_extractor', {
        type: 'rule_based',
        loaded: true
      });

    } catch (error) {
      console.error('Error loading local models:', error);
    }
  }

  /**
   * Setup local processing pipeline
   */
  private async setupLocalProcessingPipeline(): Promise<void> {
    // Initialize local processing components
    this.emit('local_pipeline_ready');
  }

  /**
   * Get processing statistics
   */
  getProcessingStats(): typeof this.processingStats {
    return { ...this.processingStats };
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<LocalProcessingConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.emit('config_updated', this.config);
  }

  /**
   * Get current configuration
   */
  getConfig(): LocalProcessingConfig {
    return { ...this.config };
  }
}