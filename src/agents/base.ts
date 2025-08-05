// src/agents/base/base-agent.ts
import { Logger } from '@nestjs/common';

export interface AgentConfig {
  name: string;
  description: string;
  instructions: string;
  model?: string;
}

export interface AgentResponse {
  content: string;
  reasoning: string;
  sources?: string[];
  metadata?: Record<string, any>;
}

export abstract class BaseAgent {
  protected readonly logger: Logger;
  protected readonly config: AgentConfig;

  constructor(config: AgentConfig) {
    this.config = config;
    this.logger = new Logger(this.constructor.name);
  }

  abstract execute(
    input: string,
    context?: Record<string, any>,
  ): Promise<AgentResponse>;

  protected logStep(step: string, context?: any) {
    this.logger.log(`[${this.config.name}] ${step}`, context);
  }

  protected logError(error: string, context?: any) {
    this.logger.error(`[${this.config.name}] ${error}`, context);
  }
}
