import { dispatchCustomEvent } from '@langchain/core/callbacks/dispatch/web';
import { SystemMessage } from '@langchain/core/messages';
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from '@langchain/core/prompts';
import { Runnable, RunnableConfig } from '@langchain/core/runnables';
import { Logger } from '@nestjs/common';
import { z } from 'zod';
import { AgentName, BaseAgentConfig } from '../../services/langgraph.service';

// Reasoning step schema for structured thought process
export const reasoningStep = z.string().describe(
  `A concise explanation of your current action to keep the user informed.
   Start with a phrase like "I am now..."
   The explanation should be in english, focusing on the immediate task or decision.`,
);

export interface ReasoningStepEvent {
  agent: AgentName;
  content: string;
}

export interface AgentResponse {
  content: string;
  agent: string;
  metadata?: Record<string, any>;
  references?: any[];
}

export abstract class BaseAgent {
  abstract logger: Logger;
  abstract name: AgentName;
  abstract compile(config: BaseAgentConfig): Promise<Runnable>;

  constructor() {}

  async streamReasoningStep(content: string, config: RunnableConfig) {
    if (!content) {
      this.logger.warn('No reasoning step provided from', this.name);
      return;
    }

    await dispatchCustomEvent(
      'onNewReasoningStep',
      {
        content,
        agent: this.name,
      } as ReasoningStepEvent,
      config,
    );
  }

  async buildSystemPromptTemplate(
    agentConfig: BaseAgentConfig,
    messagePlaceholders: string[],
    systemPrompt: string,
  ) {
    return ChatPromptTemplate.fromMessages([
      new SystemMessage(systemPrompt),
      ...messagePlaceholders.map(
        (placeholder) => new MessagesPlaceholder(placeholder),
      ),
    ]);
  }

  // Legacy support for existing agents
  abstract execute(
    message: string,
    config?: any,
    context?: Record<string, any>,
  ): Promise<AgentResponse>;

  abstract executeStream(
    message: string,
    onChunk: (chunk: string) => void,
    config?: any,
    context?: Record<string, any>,
  ): Promise<void>;

  protected log(message: string, level: 'log' | 'error' | 'warn' = 'log') {
    this.logger[level](`[${this.name}] ${message}`);
  }
}
