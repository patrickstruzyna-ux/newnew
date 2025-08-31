import { Configuration, OpenAIApi } from 'openai';
import { EventEmitter } from 'events';
import { NLPResult, Intent, Entity, IntentCategory, EntityType } from './NaturalLanguageProcessor';

export interface OpenAIConfig {
  apiKey: string;
  model: string;
  maxTokens: number;
  temperature: number;
  timeout: number;
  enableFunctionCalling: boolean;
  enableEmbeddings: boolean;
}

export interface EnhancedNLPResult extends NLPResult {
  reasoning: string;
  suggestions: string[];
  contextualUnderstanding: ContextualUnderstanding;
  semanticSimilarity?: number;
}

export interface ContextualUnderstanding {
  projectContext: ProjectContext;
  userIntent: UserIntentAnalysis;
  technicalComplexity: number;
  requiresClarification: boolean;
  clarificationQuestions: string[];
}

export interface ProjectContext {
  relevantProjects: string[];
  inferredTechnologies: string[];
  workflowStage: string;
  urgencyLevel: 'low' | 'medium' | 'high';
}

export interface UserIntentAnalysis {
  primaryGoal: string;
  secondaryGoals: string[];
  implicitNeeds: string[];
  userExpertiseLevel: 'beginner' | 'intermediate' | 'advanced';
}

export interface EmbeddingResult {
  text: string;
  embedding: number[];
  model: string;
  usage: {
    promptTokens: number;
    totalTokens: number;
  };
}

export class OpenAIService extends EventEmitter {
  private openai: OpenAIApi | null = null;
  private config: OpenAIConfig;
  private isInitialized = false;
  private requestQueue: Array<{ resolve: Function; reject: Function; request: () => Promise<any> }> = [];
  private isProcessingQueue = false;
  private rateLimitDelay = 1000; // 1 second between requests

  constructor(config: Partial<OpenAIConfig> = {}) {
    super();
    
    this.config = {
      apiKey: '',
      model: 'gpt-3.5-turbo',
      maxTokens: 1000,
      temperature: 0.3,
      timeout: 30000,
      enableFunctionCalling: true,
      enableEmbeddings: true,
      ...config
    };
  }

  /**
   * Initialize OpenAI service
   */
  async initialize(apiKey?: string): Promise<void> {
    try {
      const key = apiKey || this.config.apiKey;
      if (!key) {
        throw new Error('OpenAI API key is required');
      }

      const configuration = new Configuration({
        apiKey: key,
      });

      this.openai = new OpenAIApi(configuration);
      this.config.apiKey = key;
      this.isInitialized = true;

      // Test the connection
      await this.testConnection();
      
      this.emit('initialized');
    } catch (error) {
      this.emit('error', {
        code: 'initialization_failed',
        message: `Failed to initialize OpenAI service: ${error.message}`,
        event: error
      });
      throw error;
    }
  }

  /**
   * Test OpenAI connection
   */
  private async testConnection(): Promise<void> {
    if (!this.openai) {
      throw new Error('OpenAI not initialized');
    }

    try {
      await this.openai.listModels();
    } catch (error) {
      throw new Error(`OpenAI connection test failed: ${error.message}`);
    }
  }

  /**
   * Enhance NLP result with OpenAI processing
   */
  async enhanceNLPResult(
    nlpResult: NLPResult,
    projectContext?: string[]
  ): Promise<EnhancedNLPResult> {
    if (!this.isInitialized) {
      throw new Error('OpenAI service not initialized');
    }

    const prompt = this.buildEnhancementPrompt(nlpResult, projectContext);
    
    try {
      const response = await this.queueRequest(() => 
        this.openai!.createChatCompletion({
          model: this.config.model,
          messages: [
            {
              role: 'system',
              content: this.getSystemPrompt()
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          max_tokens: this.config.maxTokens,
          temperature: this.config.temperature,
          functions: this.config.enableFunctionCalling ? this.getFunctionDefinitions() : undefined
        })
      );

      const completion = response.data.choices[0];
      let enhancedResult: any;

      if (completion.function_call) {
        enhancedResult = JSON.parse(completion.function_call.arguments || '{}');
      } else {
        enhancedResult = this.parseEnhancementResponse(completion.message?.content || '');
      }

      return {
        ...nlpResult,
        reasoning: enhancedResult.reasoning || '',
        suggestions: enhancedResult.suggestions || [],
        contextualUnderstanding: enhancedResult.contextualUnderstanding || this.getDefaultContextualUnderstanding(),
        semanticSimilarity: enhancedResult.semanticSimilarity
      };

    } catch (error) {
      this.emit('error', {
        code: 'enhancement_failed',
        message: `Failed to enhance NLP result: ${error.message}`,
        event: error
      });
      
      // Return original result with basic enhancement
      return {
        ...nlpResult,
        reasoning: 'Basic pattern matching applied',
        suggestions: [],
        contextualUnderstanding: this.getDefaultContextualUnderstanding()
      };
    }
  }

  /**
   * Generate embeddings for semantic similarity
   */
  async generateEmbedding(text: string): Promise<EmbeddingResult> {
    if (!this.isInitialized || !this.config.enableEmbeddings) {
      throw new Error('OpenAI service not initialized or embeddings disabled');
    }

    try {
      const response = await this.queueRequest(() =>
        this.openai!.createEmbedding({
          model: 'text-embedding-ada-002',
          input: text
        })
      );

      return {
        text,
        embedding: response.data.data[0].embedding,
        model: response.data.model,
        usage: response.data.usage
      };

    } catch (error) {
      this.emit('error', {
        code: 'embedding_failed',
        message: `Failed to generate embedding: ${error.message}`,
        event: error
      });
      throw error;
    }
  }

  /**
   * Calculate semantic similarity between texts
   */
  async calculateSemanticSimilarity(text1: string, text2: string): Promise<number> {
    try {
      const [embedding1, embedding2] = await Promise.all([
        this.generateEmbedding(text1),
        this.generateEmbedding(text2)
      ]);

      return this.cosineSimilarity(embedding1.embedding, embedding2.embedding);
    } catch (error) {
      console.warn('Failed to calculate semantic similarity:', error);
      return 0;
    }
  }

  /**
   * Generate intelligent response for voice interaction
   */
  async generateResponse(
    nlpResult: EnhancedNLPResult,
    projectData?: any
  ): Promise<string> {
    if (!this.isInitialized) {
      throw new Error('OpenAI service not initialized');
    }

    const prompt = this.buildResponsePrompt(nlpResult, projectData);

    try {
      const response = await this.queueRequest(() =>
        this.openai!.createChatCompletion({
          model: this.config.model,
          messages: [
            {
              role: 'system',
              content: this.getResponseSystemPrompt()
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          max_tokens: Math.min(this.config.maxTokens, 500),
          temperature: this.config.temperature + 0.1 // Slightly more creative for responses
        })
      );

      return response.data.choices[0].message?.content?.trim() || 'I\'m not sure how to help with that.';

    } catch (error) {
      this.emit('error', {
        code: 'response_failed',
        message: `Failed to generate response: ${error.message}`,
        event: error
      });
      
      return this.getFallbackResponse(nlpResult);
    }
  }

  /**
   * Build enhancement prompt
   */
  private buildEnhancementPrompt(nlpResult: NLPResult, projectContext?: string[]): string {
    const context = projectContext ? `\nProject Context: ${projectContext.join(', ')}` : '';
    
    return `
Analyze this voice command and provide enhanced understanding:

Original Text: "${nlpResult.originalText}"
Detected Intent: ${nlpResult.intent?.name || 'unknown'} (confidence: ${nlpResult.confidence})
Entities: ${JSON.stringify(nlpResult.entities)}${context}

Please provide:
1. Reasoning for the detected intent
2. Suggestions for improvement or alternatives
3. Contextual understanding including project relevance
4. Whether clarification is needed and what questions to ask
5. Technical complexity assessment
6. User expertise level inference

Focus on software development project management context.
    `.trim();
  }

  /**
   * Build response generation prompt
   */
  private buildResponsePrompt(nlpResult: EnhancedNLPResult, projectData?: any): string {
    const projectInfo = projectData ? `\nAvailable Projects: ${JSON.stringify(projectData, null, 2)}` : '';
    
    return `
Generate a helpful response for this voice command:

User Command: "${nlpResult.originalText}"
Intent: ${nlpResult.intent?.name}
Entities: ${JSON.stringify(nlpResult.entities)}
Reasoning: ${nlpResult.reasoning}
Contextual Understanding: ${JSON.stringify(nlpResult.contextualUnderstanding)}${projectInfo}

Provide a concise, helpful response that:
1. Acknowledges what the user wants to do
2. Confirms the action being taken OR asks for clarification
3. Uses natural, conversational language
4. Is specific to software development context
5. Offers additional helpful information if relevant

Keep response under 100 words.
    `.trim();
  }

  /**
   * Get system prompt for enhancement
   */
  private getSystemPrompt(): string {
    return `
You are an AI assistant specialized in software development project management. 
You help analyze voice commands related to:
- Project navigation and management
- File operations and code analysis
- Dependency management
- Development workflow automation

Respond with structured JSON containing the requested analysis.
Be precise, practical, and focused on developer productivity.
    `.trim();
  }

  /**
   * Get system prompt for response generation
   */
  private getResponseSystemPrompt(): string {
    return `
You are a helpful voice assistant for software developers. 
You help with project management, code navigation, and development tasks.
Always respond in a natural, conversational tone.
Be concise but informative.
Acknowledge user intent and confirm actions clearly.
    `.trim();
  }

  /**
   * Get function definitions for OpenAI function calling
   */
  private getFunctionDefinitions(): any[] {
    return [
      {
        name: 'enhance_nlp_result',
        description: 'Enhance NLP result with contextual understanding',
        parameters: {
          type: 'object',
          properties: {
            reasoning: {
              type: 'string',
              description: 'Explanation of intent detection reasoning'
            },
            suggestions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Suggestions for improved commands'
            },
            contextualUnderstanding: {
              type: 'object',
              properties: {
                projectContext: {
                  type: 'object',
                  properties: {
                    relevantProjects: {
                      type: 'array',
                      items: { type: 'string' }
                    },
                    inferredTechnologies: {
                      type: 'array',
                      items: { type: 'string' }
                    },
                    workflowStage: { type: 'string' },
                    urgencyLevel: { 
                      type: 'string',
                      enum: ['low', 'medium', 'high']
                    }
                  }
                },
                userIntent: {
                  type: 'object',
                  properties: {
                    primaryGoal: { type: 'string' },
                    secondaryGoals: {
                      type: 'array',
                      items: { type: 'string' }
                    },
                    implicitNeeds: {
                      type: 'array',
                      items: { type: 'string' }
                    },
                    userExpertiseLevel: {
                      type: 'string',
                      enum: ['beginner', 'intermediate', 'advanced']
                    }
                  }
                },
                technicalComplexity: { type: 'number' },
                requiresClarification: { type: 'boolean' },
                clarificationQuestions: {
                  type: 'array',
                  items: { type: 'string' }
                }
              }
            },
            semanticSimilarity: {
              type: 'number',
              description: 'Confidence in semantic understanding (0-1)'
            }
          },
          required: ['reasoning', 'suggestions', 'contextualUnderstanding']
        }
      }
    ];
  }

  /**
   * Parse enhancement response (fallback for non-function calling)
   */
  private parseEnhancementResponse(content: string): any {
    try {
      // Try to extract JSON from response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (error) {
      console.warn('Failed to parse JSON response:', error);
    }

    // Fallback parsing
    return {
      reasoning: 'Enhanced analysis applied',
      suggestions: [],
      contextualUnderstanding: this.getDefaultContextualUnderstanding()
    };
  }

  /**
   * Get default contextual understanding
   */
  private getDefaultContextualUnderstanding(): ContextualUnderstanding {
    return {
      projectContext: {
        relevantProjects: [],
        inferredTechnologies: [],
        workflowStage: 'unknown',
        urgencyLevel: 'medium'
      },
      userIntent: {
        primaryGoal: 'Unknown',
        secondaryGoals: [],
        implicitNeeds: [],
        userExpertiseLevel: 'intermediate'
      },
      technicalComplexity: 0.5,
      requiresClarification: false,
      clarificationQuestions: []
    };
  }

  /**
   * Get fallback response
   */
  private getFallbackResponse(nlpResult: EnhancedNLPResult): string {
    if (!nlpResult.intent) {
      return "I'm not sure what you'd like me to do. Could you please rephrase your request?";
    }

    const intentName = nlpResult.intent.name.replace('_', ' ');
    return `I understand you want to ${intentName}. Let me help you with that.`;
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
      throw new Error('Vector dimensions must match');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  /**
   * Queue request to handle rate limiting
   */
  private async queueRequest<T>(request: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.requestQueue.push({ resolve, reject, request });
      this.processQueue();
    });
  }

  /**
   * Process request queue with rate limiting
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue || this.requestQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;

    while (this.requestQueue.length > 0) {
      const { resolve, reject, request } = this.requestQueue.shift()!;

      try {
        const result = await request();
        resolve(result);
      } catch (error) {
        reject(error);
      }

      // Rate limiting delay
      if (this.requestQueue.length > 0) {
        await new Promise(resolve => setTimeout(resolve, this.rateLimitDelay));
      }
    }

    this.isProcessingQueue = false;
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<OpenAIConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Check if service is available
   */
  isAvailable(): boolean {
    return this.isInitialized && !!this.config.apiKey;
  }

  /**
   * Get service status
   */
  getStatus(): {
    initialized: boolean;
    apiKeySet: boolean;
    model: string;
    queueLength: number;
  } {
    return {
      initialized: this.isInitialized,
      apiKeySet: !!this.config.apiKey,
      model: this.config.model,
      queueLength: this.requestQueue.length
    };
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    this.requestQueue.length = 0;
    this.isProcessingQueue = false;
    this.openai = null;
    this.isInitialized = false;
    this.removeAllListeners();
  }
}