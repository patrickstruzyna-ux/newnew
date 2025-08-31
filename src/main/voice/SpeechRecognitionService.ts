import { EventEmitter } from 'events';

export interface SpeechRecognitionOptions {
  language: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  confidenceThreshold: number;
  noiseReduction: boolean;
  pushToTalk: boolean;
}

export interface SpeechRecognitionResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
  alternatives: SpeechAlternative[];
  startTime: number;
  endTime: number;
}

export interface SpeechAlternative {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionError {
  code: string;
  message: string;
  event?: any;
}

export enum SpeechRecognitionProvider {
  WEB_SPEECH_API = 'web_speech_api',
  CHROME_SPEECH = 'chrome_speech',
  FALLBACK_BASIC = 'fallback_basic'
}

export class SpeechRecognitionService extends EventEmitter {
  private recognition: any = null;
  private isListening = false;
  private currentProvider: SpeechRecognitionProvider | null = null;
  private options: SpeechRecognitionOptions;
  private audioContext: AudioContext | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];

  constructor(options: Partial<SpeechRecognitionOptions> = {}) {
    super();
    
    this.options = {
      language: 'en-US',
      continuous: true,
      interimResults: true,
      maxAlternatives: 3,
      confidenceThreshold: 0.7,
      noiseReduction: true,
      pushToTalk: false,
      ...options
    };

    this.setupRecognition();
  }

  /**
   * Initialize speech recognition with best available provider
   */
  private async setupRecognition(): Promise<void> {
    // Try Web Speech API first
    if (this.isWebSpeechAPIAvailable()) {
      await this.initializeWebSpeechAPI();
      this.currentProvider = SpeechRecognitionProvider.WEB_SPEECH_API;
      this.emit('providerChanged', this.currentProvider);
      return;
    }

    // Try Chrome-specific speech recognition
    if (this.isChromeSpeechAvailable()) {
      await this.initializeChromeSpeech();
      this.currentProvider = SpeechRecognitionProvider.CHROME_SPEECH;
      this.emit('providerChanged', this.currentProvider);
      return;
    }

    // Fallback to basic recording for external processing
    await this.initializeFallbackRecording();
    this.currentProvider = SpeechRecognitionProvider.FALLBACK_BASIC;
    this.emit('providerChanged', this.currentProvider);
  }

  /**
   * Check if Web Speech API is available
   */
  private isWebSpeechAPIAvailable(): boolean {
    return typeof window !== 'undefined' && 
           ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window);
  }

  /**
   * Check if Chrome-specific speech recognition is available
   */
  private isChromeSpeechAvailable(): boolean {
    return typeof window !== 'undefined' && 
           'webkitSpeechRecognition' in window &&
           navigator.userAgent.includes('Chrome');
  }

  /**
   * Initialize Web Speech API
   */
  private async initializeWebSpeechAPI(): Promise<void> {
    const SpeechRecognition = (window as any).SpeechRecognition || 
                             (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      throw new Error('Web Speech API not supported');
    }

    this.recognition = new SpeechRecognition();
    
    // Configure recognition settings
    this.recognition.continuous = this.options.continuous;
    this.recognition.interimResults = this.options.interimResults;
    this.recognition.lang = this.options.language;
    this.recognition.maxAlternatives = this.options.maxAlternatives;

    // Set up event handlers
    this.recognition.onstart = () => {
      this.isListening = true;
      this.emit('start');
    };

    this.recognition.onend = () => {
      this.isListening = false;
      this.emit('end');
    };

    this.recognition.onerror = (event: any) => {
      const error: SpeechRecognitionError = {
        code: event.error,
        message: this.getErrorMessage(event.error),
        event
      };
      this.emit('error', error);
    };

    this.recognition.onresult = (event: any) => {
      const results: SpeechRecognitionResult[] = [];
      
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const alternatives: SpeechAlternative[] = [];
        
        for (let j = 0; j < result.length; j++) {
          alternatives.push({
            transcript: result[j].transcript,
            confidence: result[j].confidence
          });
        }

        const recognitionResult: SpeechRecognitionResult = {
          transcript: result[0].transcript,
          confidence: result[0].confidence,
          isFinal: result.isFinal,
          alternatives,
          startTime: Date.now(),
          endTime: Date.now()
        };

        // Only emit if confidence meets threshold
        if (recognitionResult.confidence >= this.options.confidenceThreshold) {
          results.push(recognitionResult);
        }
      }

      if (results.length > 0) {
        this.emit('result', results);
      }
    };

    // Set up audio noise reduction if available
    if (this.options.noiseReduction) {
      await this.setupNoiseReduction();
    }
  }

  /**
   * Initialize Chrome-specific speech recognition
   */
  private async initializeChromeSpeech(): Promise<void> {
    // Similar to Web Speech API but with Chrome-specific optimizations
    await this.initializeWebSpeechAPI();
    
    // Add Chrome-specific enhancements
    if (this.recognition) {
      // Enable Chrome's enhanced recognition
      this.recognition.serviceURI = 'wss://www.google.com/speech-api/v2/recognize';
    }
  }

  /**
   * Initialize fallback recording for external processing
   */
  private async initializeFallbackRecording(): Promise<void> {
    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: this.options.noiseReduction,
          autoGainControl: true
        } 
      });

      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        const audioBlob = new Blob(this.recordedChunks, { type: 'audio/webm' });
        this.recordedChunks = [];
        this.emit('audioRecorded', audioBlob);
      };

    } catch (error) {
      throw new Error(`Failed to initialize audio recording: ${error.message}`);
    }
  }

  /**
   * Set up audio noise reduction
   */
  private async setupNoiseReduction(): Promise<void> {
    try {
      this.audioContext = new AudioContext();
      
      // Request microphone access for noise processing
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = this.audioContext.createMediaStreamSource(stream);
      
      // Create noise reduction filter
      const filter = this.audioContext.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 200; // Remove low-frequency noise
      
      // Create gain node for volume control
      const gainNode = this.audioContext.createGain();
      gainNode.gain.value = 1.2; // Boost signal slightly
      
      // Connect audio nodes
      source.connect(filter);
      filter.connect(gainNode);
      
    } catch (error) {
      console.warn('Failed to set up noise reduction:', error);
    }
  }

  /**
   * Start speech recognition
   */
  async startListening(): Promise<void> {
    if (this.isListening) {
      return;
    }

    try {
      switch (this.currentProvider) {
        case SpeechRecognitionProvider.WEB_SPEECH_API:
        case SpeechRecognitionProvider.CHROME_SPEECH:
          if (this.recognition) {
            this.recognition.start();
          }
          break;

        case SpeechRecognitionProvider.FALLBACK_BASIC:
          if (this.mediaRecorder) {
            this.mediaRecorder.start();
            this.isListening = true;
            this.emit('start');
          }
          break;

        default:
          throw new Error('No speech recognition provider available');
      }
    } catch (error) {
      const recognitionError: SpeechRecognitionError = {
        code: 'start_failed',
        message: `Failed to start recognition: ${error.message}`,
        event: error
      };
      this.emit('error', recognitionError);
    }
  }

  /**
   * Stop speech recognition
   */
  async stopListening(): Promise<void> {
    if (!this.isListening) {
      return;
    }

    try {
      switch (this.currentProvider) {
        case SpeechRecognitionProvider.WEB_SPEECH_API:
        case SpeechRecognitionProvider.CHROME_SPEECH:
          if (this.recognition) {
            this.recognition.stop();
          }
          break;

        case SpeechRecognitionProvider.FALLBACK_BASIC:
          if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            this.mediaRecorder.stop();
            this.isListening = false;
            this.emit('end');
          }
          break;
      }
    } catch (error) {
      const recognitionError: SpeechRecognitionError = {
        code: 'stop_failed',
        message: `Failed to stop recognition: ${error.message}`,
        event: error
      };
      this.emit('error', recognitionError);
    }
  }

  /**
   * Abort speech recognition
   */
  async abortListening(): Promise<void> {
    if (!this.isListening) {
      return;
    }

    try {
      switch (this.currentProvider) {
        case SpeechRecognitionProvider.WEB_SPEECH_API:
        case SpeechRecognitionProvider.CHROME_SPEECH:
          if (this.recognition) {
            this.recognition.abort();
          }
          break;

        case SpeechRecognitionProvider.FALLBACK_BASIC:
          if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            this.mediaRecorder.stop();
            this.recordedChunks = []; // Clear recorded data
            this.isListening = false;
            this.emit('abort');
          }
          break;
      }
    } catch (error) {
      console.error('Failed to abort recognition:', error);
    }
  }

  /**
   * Update recognition options
   */
  updateOptions(newOptions: Partial<SpeechRecognitionOptions>): void {
    this.options = { ...this.options, ...newOptions };
    
    // Apply new options to current recognition instance
    if (this.recognition) {
      this.recognition.lang = this.options.language;
      this.recognition.continuous = this.options.continuous;
      this.recognition.interimResults = this.options.interimResults;
      this.recognition.maxAlternatives = this.options.maxAlternatives;
    }
  }

  /**
   * Check if currently listening
   */
  isCurrentlyListening(): boolean {
    return this.isListening;
  }

  /**
   * Get current provider
   */
  getCurrentProvider(): SpeechRecognitionProvider | null {
    return this.currentProvider;
  }

  /**
   * Get supported languages
   */
  getSupportedLanguages(): string[] {
    // Common supported languages for Web Speech API
    return [
      'en-US', 'en-GB', 'en-AU', 'en-CA', 'en-IN', 'en-NZ', 'en-ZA',
      'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'ja-JP', 'ko-KR', 'zh-CN',
      'zh-TW', 'pt-BR', 'ru-RU', 'ar-SA', 'hi-IN', 'th-TH', 'tr-TR'
    ];
  }

  /**
   * Test microphone access
   */
  async testMicrophone(): Promise<boolean> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get error message for error codes
   */
  private getErrorMessage(errorCode: string): string {
    const errorMessages: Record<string, string> = {
      'aborted': 'Speech recognition was aborted',
      'audio-capture': 'Failed to capture audio',
      'bad-grammar': 'Grammar error in speech recognition',
      'language-not-supported': 'Language not supported',
      'network': 'Network error during speech recognition',
      'no-speech': 'No speech was detected',
      'not-allowed': 'Permission to use microphone was denied',
      'service-not-allowed': 'Speech recognition service not allowed'
    };

    return errorMessages[errorCode] || `Unknown error: ${errorCode}`;
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    if (this.isListening) {
      this.abortListening();
    }

    if (this.recognition) {
      this.recognition = null;
    }

    if (this.mediaRecorder) {
      this.mediaRecorder = null;
    }

    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }

    this.removeAllListeners();
  }
}