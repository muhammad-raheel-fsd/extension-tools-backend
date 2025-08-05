// src/services/ollama/ollama.service.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

export interface OllamaResponse {
  model: string;
  created_at: string;
  message: {
    role: string;
    content: string;
  };
  done: boolean;
  total_duration: number;
  load_duration: number;
  prompt_eval_count: number;
  prompt_eval_duration: number;
  eval_count: number;
  eval_duration: number;
}

export interface OllamaMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

@Injectable()
export class OllamaService implements OnModuleInit {
  private readonly logger = new Logger(OllamaService.name);
  private readonly baseUrl: string;
  private readonly llmModel: string;
  private readonly embeddingModel: string;

  // Simple embedding cache to speed up repeated queries
  private embeddingCache = new Map<string, number[]>();
  private readonly maxCacheSize = 100;

  constructor(private readonly configService: ConfigService) {
    const config = this.configService.get('config');
    const ollamaConfig = config?.ollama || {
      host: 'localhost',
      port: 11434,
      models: { llm: 'llama3.2:3b', embedding: 'nomic-embed-text' },
    };

    this.baseUrl =
      ollamaConfig.baseUrl ||
      `http://${ollamaConfig.host}:${ollamaConfig.port}`;
    this.llmModel = ollamaConfig.models.llm;
    this.embeddingModel = ollamaConfig.models.embedding;
  }

  async onModuleInit() {
    await this.checkOllamaConnection();
    await this.ensureModelsAvailable();
  }

  private async checkOllamaConnection() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`);
      this.logger.log('✅ Ollama connection successful');
      this.logger.log(
        `Available models: ${response.data.models.map((m) => m.name).join(', ')}`,
      );
    } catch (error) {
      this.logger.error('❌ Failed to connect to Ollama:', error.message);
      throw new Error('Ollama connection failed');
    }
  }

  private async ensureModelsAvailable() {
    try {
      // Check if models are available
      const response = await axios.get(`${this.baseUrl}/api/tags`);
      const availableModels = response.data.models.map((m) => m.name);

      if (!availableModels.includes(this.llmModel)) {
        this.logger.warn(`Model ${this.llmModel} not found. Pulling...`);
        await this.pullModel(this.llmModel);
      }

      if (!availableModels.includes(this.embeddingModel)) {
        this.logger.warn(
          `Embedding model ${this.embeddingModel} not found. Pulling...`,
        );
        await this.pullModel(this.embeddingModel);
      }
    } catch (error) {
      this.logger.error(
        'Failed to ensure models are available:',
        error.message,
      );
    }
  }

  private async pullModel(model: string) {
    try {
      this.logger.log(`Pulling model: ${model}`);
      await axios.post(`${this.baseUrl}/api/pull`, { name: model });
      this.logger.log(`✅ Model ${model} pulled successfully`);
    } catch (error) {
      this.logger.error(`Failed to pull model ${model}:`, error.message);
      throw error;
    }
  }

  async chat(
    messages: OllamaMessage[],
    model?: string,
  ): Promise<OllamaResponse> {
    try {
      const response = await axios.post(`${this.baseUrl}/api/chat`, {
        model: model || this.llmModel,
        messages,
        stream: false,
        options: {
          // Optimized for RAG performance - prioritize speed over creativity
          num_predict: 256, // Shorter responses for RAG
          temperature: 0.1, // Lower temperature for faster, more focused responses
          top_k: 10, // Fewer token choices for faster sampling
          top_p: 0.7, // More focused sampling
          num_ctx: 1024, // Smaller context window for faster processing
          repeat_penalty: 1.05, // Light repeat penalty
          seed: 42, // Consistent results
          num_thread: 8, // Use more threads if available
        },
      });

      return response.data;
    } catch (error) {
      this.logger.error('Ollama chat error:', error.message);
      throw error;
    }
  }

  // Add specialized fast RAG method
  async ragChat(
    messages: OllamaMessage[],
    model?: string,
  ): Promise<OllamaResponse> {
    try {
      const response = await axios.post(`${this.baseUrl}/api/chat`, {
        model: model || this.llmModel,
        messages,
        stream: false,
        options: {
          // Ultra-optimized for RAG applications
          num_predict: 200, // Very short responses
          temperature: 0.05, // Almost deterministic for speed
          top_k: 5, // Very few token choices
          top_p: 0.6, // Focused sampling
          num_ctx: 800, // Small context window
          repeat_penalty: 1.0, // No repeat penalty for speed
          seed: 42, // Consistent results
          num_thread: 8, // Use available threads
          tfs_z: 1.0, // Tail free sampling for speed
        },
      });

      return response.data;
    } catch (error) {
      this.logger.error('Ollama RAG chat error:', error.message);
      throw error;
    }
  }

  async fastWebScrapingChat(
    messages: OllamaMessage[],
    model?: string,
  ): Promise<OllamaResponse> {
    try {
      const response = await axios.post(`${this.baseUrl}/api/chat`, {
        model: model || this.llmModel,
        messages,
        stream: false,
        options: {
          // Ultra-aggressive optimizations for web scraping - prioritize speed
          num_predict: 7000, // Increased to 7000 for longer articles as requested
          temperature: 0.1, // Lower temperature for deterministic, fast responses
          top_k: 5, // Very few token choices for maximum speed
          top_p: 0.5, // More focused sampling
          num_ctx: 2048, // Increased to handle web content properly
          repeat_penalty: 1.0, // Disable repeat penalty for speed
          seed: 42, // Consistent results
          num_thread: 8, // Use available threads
          tfs_z: 1.0, // Tail free sampling for speed
          typical_p: 1.0, // Disable typical sampling for speed
        },
      });

      return response.data;
    } catch (error) {
      this.logger.error('Ollama fast web scraping chat error:', error.message);
      throw error;
    }
  }

  // Add streaming chat methods for real-time responses
  async streamChat(
    messages: OllamaMessage[],
    onChunk: (chunk: string) => void,
    model?: string,
  ): Promise<void> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/api/chat`,
        {
          model: model || this.llmModel,
          messages,
          stream: true,
          options: {
            num_predict: 7000, // Increased for longer content
            temperature: 0.1,
            top_k: 5,
            top_p: 0.5,
            num_ctx: 2048,
            repeat_penalty: 1.0,
            seed: 42,
            num_thread: 8,
          },
        },
        {
          responseType: 'stream',
        },
      );

      response.data.on('data', (chunk: Buffer) => {
        const lines = chunk.toString().split('\n');
        for (const line of lines) {
          if (line.trim()) {
            try {
              const data = JSON.parse(line);
              if (data.message && data.message.content) {
                onChunk(data.message.content);
              }
            } catch (e) {
              // Ignore JSON parse errors for partial chunks
            }
          }
        }
      });

      return new Promise((resolve, reject) => {
        response.data.on('end', resolve);
        response.data.on('error', reject);
      });
    } catch (error) {
      this.logger.error('Ollama stream chat error:', error.message);
      throw error;
    }
  }

  async streamWebScrapingChat(
    messages: OllamaMessage[],
    onChunk: (chunk: string) => void,
    model?: string,
  ): Promise<void> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/api/chat`,
        {
          model: model || this.llmModel,
          messages,
          stream: true,
          options: {
            num_predict: 7000, // Increased for longer articles
            temperature: 0.1,
            top_k: 5,
            top_p: 0.5,
            num_ctx: 2048,
            repeat_penalty: 1.0,
            seed: 42,
            num_thread: 8,
            tfs_z: 1.0,
            typical_p: 1.0,
          },
        },
        {
          responseType: 'stream',
        },
      );

      response.data.on('data', (chunk: Buffer) => {
        const lines = chunk.toString().split('\n');
        for (const line of lines) {
          if (line.trim()) {
            try {
              const data = JSON.parse(line);
              if (data.message && data.message.content) {
                onChunk(data.message.content);
              }
            } catch (e) {
              // Ignore JSON parse errors for partial chunks
            }
          }
        }
      });

      return new Promise((resolve, reject) => {
        response.data.on('end', resolve);
        response.data.on('error', reject);
      });
    } catch (error) {
      this.logger.error(
        'Ollama stream web scraping chat error:',
        error.message,
      );
      throw error;
    }
  }

  async generateEmbedding(text: string): Promise<number[]> {
    try {
      // Check cache first
      const cacheKey = text.toLowerCase().trim();
      const cached = this.embeddingCache.get(cacheKey);
      if (cached) {
        this.logger.log(
          `Using cached embedding for: ${text.substring(0, 50)}...`,
        );
        return cached;
      }

      // Generate new embedding
      const response = await axios.post(`${this.baseUrl}/api/embeddings`, {
        model: this.embeddingModel,
        prompt: text,
      });

      const embedding = response.data.embedding;

      // Cache the result (with size limit)
      if (this.embeddingCache.size >= this.maxCacheSize) {
        // Remove oldest entry
        const firstKey = this.embeddingCache.keys().next().value;
        this.embeddingCache.delete(firstKey);
      }
      this.embeddingCache.set(cacheKey, embedding);

      return embedding;
    } catch (error) {
      this.logger.error('Ollama embedding error:', error.message);
      throw error;
    }
  }

  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    const embeddings = await Promise.all(
      texts.map((text) => this.generateEmbedding(text)),
    );
    return embeddings;
  }
}
