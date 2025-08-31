import { EventEmitter } from 'events';
import { SpeechRecognitionService, SpeechRecognitionOptions, SpeechRecognitionResult } from './SpeechRecognitionService';

export interface AudioProcessingOptions {
  noiseReduction: boolean;
  autoGainControl: boolean;
  echoCancellation: boolean;
  volumeNormalization: boolean;
  silenceDetection: boolean;
  silenceThreshold: number;
  minimumSpeechDuration: number;
  maximumSpeechDuration: number;
  bufferSize: number;
}

export interface ProcessedAudioResult {
  originalAudio: Blob;
  processedAudio: Blob;
  audioDuration: number;
  speechDetected: boolean;
  noiseLevel: number;
  signalToNoiseRatio: number;
}

export interface TranscriptionResult {
  text: string;
  confidence: number;
  alternatives: Array<{ text: string; confidence: number }>;
  processingTime: number;
  audioQuality: AudioQualityMetrics;
  segments: TranscriptionSegment[];
}

export interface TranscriptionSegment {
  text: string;
  startTime: number;
  endTime: number;
  confidence: number;
  speaker?: string;
}

export interface AudioQualityMetrics {
  signalLevel: number;
  noiseLevel: number;
  clarity: number;
  stability: number;
  isAcceptable: boolean;
}

export class SpeechToTextProcessor extends EventEmitter {
  private speechRecognition: SpeechRecognitionService;
  private audioContext: AudioContext | null = null;
  private audioProcessor: AudioWorkletNode | null = null;
  private mediaStream: MediaStream | null = null;
  private isProcessing = false;
  private processingOptions: AudioProcessingOptions;
  private audioBuffer: Float32Array[] = [];
  private lastSpeechTime = 0;
  private silenceTimer: NodeJS.Timeout | null = null;

  constructor(
    speechOptions: Partial<SpeechRecognitionOptions> = {},
    processingOptions: Partial<AudioProcessingOptions> = {}
  ) {
    super();

    this.processingOptions = {
      noiseReduction: true,
      autoGainControl: true,
      echoCancellation: true,
      volumeNormalization: true,
      silenceDetection: true,
      silenceThreshold: 0.01, // 1% threshold
      minimumSpeechDuration: 500, // 500ms minimum
      maximumSpeechDuration: 30000, // 30 seconds maximum
      bufferSize: 4096,
      ...processingOptions
    };

    this.speechRecognition = new SpeechRecognitionService(speechOptions);
    this.setupEventHandlers();
  }

  /**
   * Set up event handlers for speech recognition
   */
  private setupEventHandlers(): void {
    this.speechRecognition.on('start', () => {
      this.emit('start');
    });

    this.speechRecognition.on('end', () => {
      this.emit('end');
    });

    this.speechRecognition.on('error', (error) => {
      this.emit('error', error);
    });

    this.speechRecognition.on('result', async (results: SpeechRecognitionResult[]) => {
      const processedResults = await this.processRecognitionResults(results);
      this.emit('transcription', processedResults);
    });

    this.speechRecognition.on('audioRecorded', async (audioBlob: Blob) => {
      const processedResult = await this.processAudioBlob(audioBlob);
      this.emit('audioProcessed', processedResult);
    });
  }

  /**
   * Initialize audio processing system
   */
  async initialize(): Promise<void> {
    try {
      // Initialize audio context
      this.audioContext = new AudioContext();
      
      // Load audio worklet for advanced processing
      if (this.audioContext.audioWorklet) {
        await this.loadAudioWorklet();
      }

      // Request microphone access with enhanced audio constraints
      const constraints: MediaStreamConstraints = {
        audio: {
          echoCancellation: this.processingOptions.echoCancellation,
          noiseSuppression: this.processingOptions.noiseReduction,
          autoGainControl: this.processingOptions.autoGainControl,
          channelCount: 1,
          sampleRate: 16000, // Optimal for speech recognition
          latency: 0.01 // Low latency for real-time processing
        }
      };

      this.mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      
      this.emit('initialized');
    } catch (error) {
      this.emit('error', { 
        code: 'initialization_failed',
        message: `Failed to initialize audio processing: ${error.message}`,
        event: error
      });
    }
  }

  /**
   * Load audio worklet for advanced audio processing
   */
  private async loadAudioWorklet(): Promise<void> {
    if (!this.audioContext) return;

    try {
      // Create inline audio worklet code
      const workletCode = `
        class AudioProcessor extends AudioWorkletProcessor {
          constructor() {
            super();
            this.bufferSize = 4096;
            this.buffer = new Float32Array(this.bufferSize);
            this.bufferIndex = 0;
            this.noiseProfile = new Float32Array(1024);
            this.learning = true;
            this.learningFrames = 0;
          }

          process(inputs, outputs, parameters) {
            const input = inputs[0];
            const output = outputs[0];
            
            if (input.length > 0) {
              const inputChannel = input[0];
              const outputChannel = output[0];
              
              for (let i = 0; i < inputChannel.length; i++) {
                // Apply noise reduction
                const processedSample = this.processAudioSample(inputChannel[i]);
                outputChannel[i] = processedSample;
                
                // Buffer for analysis
                this.buffer[this.bufferIndex] = processedSample;
                this.bufferIndex = (this.bufferIndex + 1) % this.bufferSize;
                
                // Send analysis data periodically
                if (this.bufferIndex % 1024 === 0) {
                  this.analyzeAudio();
                }
              }
            }
            
            return true;
          }

          processAudioSample(sample) {
            // Simple noise gate
            const threshold = 0.01;
            if (Math.abs(sample) < threshold) {
              return sample * 0.1; // Attenuate noise
            }
            
            // Volume normalization
            const normalizedSample = Math.tanh(sample * 2) * 0.8;
            return normalizedSample;
          }

          analyzeAudio() {
            const rms = this.calculateRMS();
            const spectralCentroid = this.calculateSpectralCentroid();
            
            this.port.postMessage({
              type: 'audioAnalysis',
              rms,
              spectralCentroid,
              timestamp: Date.now()
            });
          }

          calculateRMS() {
            let sum = 0;
            for (let i = 0; i < this.bufferSize; i++) {
              sum += this.buffer[i] * this.buffer[i];
            }
            return Math.sqrt(sum / this.bufferSize);
          }

          calculateSpectralCentroid() {
            // Simplified spectral centroid calculation
            return 0.5; // Placeholder
          }
        }

        registerProcessor('audio-processor', AudioProcessor);
      `;

      // Create blob URL for worklet
      const blob = new Blob([workletCode], { type: 'application/javascript' });
      const workletUrl = URL.createObjectURL(blob);

      await this.audioContext.audioWorklet.addModule(workletUrl);
      
      // Clean up blob URL
      URL.revokeObjectURL(workletUrl);

    } catch (error) {
      console.warn('Failed to load audio worklet, using fallback processing:', error);
    }
  }

  /**
   * Start speech-to-text processing
   */
  async startProcessing(): Promise<void> {
    if (this.isProcessing) {
      return;
    }

    if (!this.audioContext || !this.mediaStream) {
      await this.initialize();
    }

    try {
      // Set up audio processing pipeline
      await this.setupAudioPipeline();
      
      // Start speech recognition
      await this.speechRecognition.startListening();
      
      this.isProcessing = true;
      this.lastSpeechTime = Date.now();
      
      // Start silence detection
      if (this.processingOptions.silenceDetection) {
        this.startSilenceDetection();
      }

    } catch (error) {
      this.emit('error', {
        code: 'start_failed',
        message: `Failed to start processing: ${error.message}`,
        event: error
      });
    }
  }

  /**
   * Stop speech-to-text processing
   */
  async stopProcessing(): Promise<void> {
    if (!this.isProcessing) {
      return;
    }

    try {
      await this.speechRecognition.stopListening();
      this.cleanupAudioPipeline();
      this.isProcessing = false;
      
      if (this.silenceTimer) {
        clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
      }

    } catch (error) {
      this.emit('error', {
        code: 'stop_failed',
        message: `Failed to stop processing: ${error.message}`,
        event: error
      });
    }
  }

  /**
   * Set up audio processing pipeline
   */
  private async setupAudioPipeline(): Promise<void> {
    if (!this.audioContext || !this.mediaStream) return;

    const source = this.audioContext.createMediaStreamSource(this.mediaStream);
    
    // Create audio processor if available
    if (this.audioContext.audioWorklet) {
      try {
        this.audioProcessor = new AudioWorkletNode(this.audioContext, 'audio-processor');
        
        this.audioProcessor.port.onmessage = (event) => {
          if (event.data.type === 'audioAnalysis') {
            this.handleAudioAnalysis(event.data);
          }
        };

        source.connect(this.audioProcessor);
        this.audioProcessor.connect(this.audioContext.destination);
      } catch (error) {
        console.warn('AudioWorklet not available, using ScriptProcessor fallback');
        this.setupScriptProcessor(source);
      }
    } else {
      this.setupScriptProcessor(source);
    }
  }

  /**
   * Set up fallback script processor
   */
  private setupScriptProcessor(source: MediaStreamAudioSourceNode): void {
    if (!this.audioContext) return;

    const processor = this.audioContext.createScriptProcessor(
      this.processingOptions.bufferSize, 1, 1
    );

    processor.onaudioprocess = (event) => {
      const inputBuffer = event.inputBuffer.getChannelData(0);
      const outputBuffer = event.outputBuffer.getChannelData(0);
      
      // Simple audio processing
      for (let i = 0; i < inputBuffer.length; i++) {
        outputBuffer[i] = this.processAudioSample(inputBuffer[i]);
      }
      
      // Analyze audio quality
      const rms = this.calculateRMS(inputBuffer);
      this.handleAudioAnalysis({ rms, timestamp: Date.now() });
    };

    source.connect(processor);
    processor.connect(this.audioContext.destination);
  }

  /**
   * Process individual audio sample
   */
  private processAudioSample(sample: number): number {
    // Apply noise gate
    if (Math.abs(sample) < this.processingOptions.silenceThreshold) {
      return sample * 0.1;
    }

    // Volume normalization
    if (this.processingOptions.volumeNormalization) {
      return Math.tanh(sample * 2) * 0.8;
    }

    return sample;
  }

  /**
   * Calculate RMS (Root Mean Square) for audio level
   */
  private calculateRMS(buffer: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) {
      sum += buffer[i] * buffer[i];
    }
    return Math.sqrt(sum / buffer.length);
  }

  /**
   * Handle audio analysis data
   */
  private handleAudioAnalysis(data: any): void {
    const { rms, timestamp } = data;
    
    // Update speech detection
    if (rms > this.processingOptions.silenceThreshold) {
      this.lastSpeechTime = timestamp;
    }

    // Emit audio level for UI feedback
    this.emit('audioLevel', { level: rms, timestamp });
  }

  /**
   * Start silence detection
   */
  private startSilenceDetection(): void {
    const checkSilence = () => {
      const silenceDuration = Date.now() - this.lastSpeechTime;
      
      if (silenceDuration > 2000) { // 2 seconds of silence
        this.emit('silenceDetected', { duration: silenceDuration });
      }
      
      this.silenceTimer = setTimeout(checkSilence, 500);
    };

    checkSilence();
  }

  /**
   * Process recognition results with quality analysis
   */
  private async processRecognitionResults(
    results: SpeechRecognitionResult[]
  ): Promise<TranscriptionResult[]> {
    const processedResults: TranscriptionResult[] = [];

    for (const result of results) {
      const audioQuality = this.assessAudioQuality(result);
      
      const transcriptionResult: TranscriptionResult = {
        text: result.transcript,
        confidence: result.confidence,
        alternatives: result.alternatives.map(alt => ({
          text: alt.transcript,
          confidence: alt.confidence
        })),
        processingTime: result.endTime - result.startTime,
        audioQuality,
        segments: this.segmentTranscription(result)
      };

      processedResults.push(transcriptionResult);
    }

    return processedResults;
  }

  /**
   * Process audio blob for external transcription
   */
  private async processAudioBlob(audioBlob: Blob): Promise<ProcessedAudioResult> {
    // Create processed audio blob with noise reduction
    const processedBlob = await this.applyAudioProcessing(audioBlob);
    
    const audioDuration = await this.getAudioDuration(audioBlob);
    const speechDetected = await this.detectSpeech(audioBlob);
    const { noiseLevel, signalToNoiseRatio } = await this.analyzeAudioBlob(audioBlob);

    return {
      originalAudio: audioBlob,
      processedAudio: processedBlob,
      audioDuration,
      speechDetected,
      noiseLevel,
      signalToNoiseRatio
    };
  }

  /**
   * Apply audio processing to blob
   */
  private async applyAudioProcessing(audioBlob: Blob): Promise<Blob> {
    // For now, return original blob
    // In a full implementation, this would apply FFT-based noise reduction
    return audioBlob;
  }

  /**
   * Get audio duration from blob
   */
  private async getAudioDuration(audioBlob: Blob): Promise<number> {
    return new Promise((resolve, reject) => {
      const audio = new Audio();
      audio.onloadedmetadata = () => resolve(audio.duration * 1000); // Convert to ms
      audio.onerror = reject;
      audio.src = URL.createObjectURL(audioBlob);
    });
  }

  /**
   * Detect speech in audio blob
   */
  private async detectSpeech(audioBlob: Blob): Promise<boolean> {
    // Simple speech detection based on audio energy
    // In a full implementation, this would use more sophisticated VAD
    return audioBlob.size > 1000; // Basic size threshold
  }

  /**
   * Analyze audio blob for quality metrics
   */
  private async analyzeAudioBlob(audioBlob: Blob): Promise<{
    noiseLevel: number;
    signalToNoiseRatio: number;
  }> {
    // Placeholder analysis
    return {
      noiseLevel: 0.1,
      signalToNoiseRatio: 15.0
    };
  }

  /**
   * Assess audio quality from recognition result
   */
  private assessAudioQuality(result: SpeechRecognitionResult): AudioQualityMetrics {
    // Calculate quality metrics based on confidence and other factors
    const signalLevel = 0.8; // Placeholder
    const noiseLevel = 0.2; // Placeholder
    const clarity = result.confidence;
    const stability = result.alternatives.length > 1 ? 
      1 - Math.abs(result.confidence - result.alternatives[0].confidence) : 1;

    const isAcceptable = clarity > 0.7 && stability > 0.5;

    return {
      signalLevel,
      noiseLevel,
      clarity,
      stability,
      isAcceptable
    };
  }

  /**
   * Segment transcription into meaningful parts
   */
  private segmentTranscription(result: SpeechRecognitionResult): TranscriptionSegment[] {
    // Simple segmentation by sentence boundaries
    const sentences = result.transcript.split(/[.!?]+/).filter(s => s.trim());
    const segmentDuration = (result.endTime - result.startTime) / sentences.length;

    return sentences.map((sentence, index) => ({
      text: sentence.trim(),
      startTime: result.startTime + (index * segmentDuration),
      endTime: result.startTime + ((index + 1) * segmentDuration),
      confidence: result.confidence
    }));
  }

  /**
   * Clean up audio pipeline
   */
  private cleanupAudioPipeline(): void {
    if (this.audioProcessor) {
      this.audioProcessor.disconnect();
      this.audioProcessor = null;
    }
  }

  /**
   * Update processing options
   */
  updateOptions(newOptions: Partial<AudioProcessingOptions>): void {
    this.processingOptions = { ...this.processingOptions, ...newOptions };
  }

  /**
   * Get current processing status
   */
  isCurrentlyProcessing(): boolean {
    return this.isProcessing;
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    this.stopProcessing();
    
    if (this.speechRecognition) {
      this.speechRecognition.destroy();
    }

    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }

    this.removeAllListeners();
  }
}