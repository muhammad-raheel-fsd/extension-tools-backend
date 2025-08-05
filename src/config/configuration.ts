// src/config/configuration.ts
import { registerAs } from '@nestjs/config';
import * as Joi from 'joi';

export const configurationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),

  // Database
  DB_TYPE: Joi.string().valid('sqlite', 'mysql', 'postgres').default('sqlite'),
  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().default(3306),
  DB_USERNAME: Joi.string().default('root'),
  DB_PASSWORD: Joi.string().default(''),
  DB_DATABASE: Joi.string().default('rag_backend'),

  // Ollama
  OLLAMA_HOST: Joi.string().default('localhost'),
  OLLAMA_PORT: Joi.number().default(11434),
  OLLAMA_LLM_MODEL: Joi.string().default('llama3.2:1b'),
  OLLAMA_EMBEDDING_MODEL: Joi.string().default('nomic-embed-text:latest'),

  // Weaviate
  WEAVIATE_HOST: Joi.string().default('localhost'),
  WEAVIATE_PORT: Joi.number().default(8080),
  WEAVIATE_SCHEME: Joi.string().default('http'),
  WEAVIATE_API_KEY: Joi.string().optional(),

  // File Upload
  UPLOAD_MAX_FILE_SIZE: Joi.number().default(10 * 1024 * 1024), // 10MB
  UPLOAD_ALLOWED_EXTENSIONS: Joi.string().default('pdf,docx,txt,md'),
  UPLOAD_DESTINATION: Joi.string().default('./uploads'),

  // Security
  JWT_SECRET: Joi.string().default('your-secret-key'),
  RATE_LIMIT_TTL: Joi.number().default(60),
  RATE_LIMIT_MAX: Joi.number().default(100),

  // Logging
  LOG_LEVEL: Joi.string().default('info'),
  LOG_FILE: Joi.string().default('app.log'),
});

interface ValidatedConfig {
  NODE_ENV: string;
  PORT: number;
  DB_TYPE: string;
  DB_HOST: string;
  DB_PORT: number;
  DB_USERNAME: string;
  DB_PASSWORD: string;
  DB_DATABASE: string;
  OLLAMA_HOST: string;
  OLLAMA_PORT: number;
  OLLAMA_LLM_MODEL: string;
  OLLAMA_EMBEDDING_MODEL: string;
  WEAVIATE_HOST: string;
  WEAVIATE_PORT: number;
  WEAVIATE_SCHEME: string;
  WEAVIATE_API_KEY?: string;
  UPLOAD_MAX_FILE_SIZE: number;
  UPLOAD_ALLOWED_EXTENSIONS: string;
  UPLOAD_DESTINATION: string;
  JWT_SECRET: string;
  RATE_LIMIT_TTL: number;
  RATE_LIMIT_MAX: number;
  LOG_LEVEL: string;
  LOG_FILE: string;
}

export default registerAs('config', () => {
  const result = configurationSchema.validate(process.env, {
    allowUnknown: true,
  });

  if (result.error) {
    throw new Error(`Configuration validation error: ${result.error.message}`);
  }

  const config = result.value as ValidatedConfig;

  return {
    nodeEnv: config.NODE_ENV,
    port: config.PORT,

    database: {
      type: config.DB_TYPE,
      host: config.DB_HOST,
      port: config.DB_PORT,
      username: config.DB_USERNAME,
      password: config.DB_PASSWORD,
      database: config.DB_DATABASE,
    },

    ollama: {
      host: config.OLLAMA_HOST,
      port: config.OLLAMA_PORT,
      baseUrl: `http://${config.OLLAMA_HOST}:${config.OLLAMA_PORT}`,
      models: {
        llm: config.OLLAMA_LLM_MODEL,
        embedding: config.OLLAMA_EMBEDDING_MODEL,
      },
    },

    weaviate: {
      host: config.WEAVIATE_HOST,
      port: config.WEAVIATE_PORT,
      scheme: config.WEAVIATE_SCHEME,
      apiKey: config.WEAVIATE_API_KEY,
    },

    upload: {
      maxFileSize: config.UPLOAD_MAX_FILE_SIZE,
      allowedExtensions: config.UPLOAD_ALLOWED_EXTENSIONS.split(','),
      destination: config.UPLOAD_DESTINATION,
    },

    security: {
      jwtSecret: config.JWT_SECRET,
      rateLimit: {
        ttl: config.RATE_LIMIT_TTL,
        max: config.RATE_LIMIT_MAX,
      },
    },

    logging: {
      level: config.LOG_LEVEL,
      file: config.LOG_FILE,
    },
  };
});
