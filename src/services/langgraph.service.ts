import { Injectable, Logger } from '@nestjs/common';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { ChatOllama } from '@langchain/ollama';

export enum AgentName {
  GENERALIST = 'generalist',
  DOCUMENT_RAG = 'document-rag',
  WEB_SCRAPER = 'web-scraper',
}

export enum GeneralistTool {
  TALK_TO_AGENT = 'talkToAgentTool',
  UPDATE_CHAT_CONTEXT = 'updateChatContextTool',
}

export interface BaseAgentConfig {
  assistantName: string;
  llm: BaseChatModel;
  availableAgents: (AgentName | GeneralistTool)[];
  instructions?: string;
  chatContext?: Record<string, any>;
  conversationId: string;
}

@Injectable()
export class LangGraphService {
  private readonly logger = new Logger('LangGraphService');

  async buildAgentConfig(
    conversationId: string,
    assistantName = 'ExtensionGPT',
    instructions?: string,
  ): Promise<BaseAgentConfig> {
    // Get available agents based on current setup
    const availableAgents = this.getAvailableAgents();

    // Create LLM instance
    const llm = new ChatOllama({
      model: 'llama3.2:3b',
      baseUrl: 'http://localhost:11434',
      temperature: 0.7,
    });

    return {
      assistantName,
      llm,
      instructions,
      availableAgents,
      conversationId,
      chatContext: {},
    };
  }

  private getAvailableAgents(): (AgentName | GeneralistTool)[] {
    // Include all available agents and generalist tools
    const generalistTools = Object.values(GeneralistTool).filter(
      (tool) => tool !== GeneralistTool.TALK_TO_AGENT,
    );

    const agentsToTalkTo = [AgentName.DOCUMENT_RAG, AgentName.WEB_SCRAPER];

    return [...agentsToTalkTo, ...generalistTools];
  }

  getAgentDescription(agent: AgentName): string {
    switch (agent) {
      case AgentName.DOCUMENT_RAG:
        return 'Document RAG Agent: Specializes in answering questions based on uploaded documents using RAG (Retrieval Augmented Generation). Use this for queries about document content, technical specifications, or knowledge contained in uploaded files.';

      case AgentName.WEB_SCRAPER:
        return 'Web Scraper Agent: Specializes in extracting and analyzing information from web pages. Use this when the user provides URLs or asks for real-time web information that needs to be scraped and analyzed.';

      case AgentName.GENERALIST:
        return 'Generalist Agent: Acts as a conversational orchestrator that decides which specialized agent to use based on the user query. It can also store context and provide general assistance.';

      default:
        return 'Unknown agent';
    }
  }

  getAllAgentDescriptions(): string {
    return Object.values(AgentName)
      .filter((agent) => agent !== AgentName.GENERALIST)
      .map((agent) => `- ${agent}: ${this.getAgentDescription(agent)}`)
      .join('\n');
  }
}
