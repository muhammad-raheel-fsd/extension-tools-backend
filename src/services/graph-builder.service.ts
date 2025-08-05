import { Injectable, Logger } from '@nestjs/common';
import { HumanMessage, AIMessage } from '@langchain/core/messages';
import {
  LangGraphService,
  AgentName,
  BaseAgentConfig,
} from './langgraph.service';
import { GeneralistAgent } from '../agents/generalist/generalist.agent';
import { DocumentRagAgent } from '../agents/document-rag/document-rag.agent';
import { WebScraperAgent } from '../agents/web-scraper/web-scraper.agent';

@Injectable()
export class GraphBuilderService {
  private readonly logger = new Logger('GraphBuilderService');

  constructor(
    private readonly langGraphService: LangGraphService,
    private readonly generalistAgent: GeneralistAgent,
    private readonly documentRagAgent: DocumentRagAgent,
    private readonly webScraperAgent: WebScraperAgent,
  ) {}

  async processMessage(
    conversationId: string,
    message: string,
    onChunk?: (chunk: string) => void,
  ): Promise<string> {
    this.logger.log('Processing message through Generalist supervisor');

    try {
      // Build agent configuration
      const agentConfig =
        await this.langGraphService.buildAgentConfig(conversationId);

      if (onChunk) {
        onChunk('🤖 Generalist agent analyzing your request...\n\n');
      }

      // Step 1: Always start with the Generalist agent (supervisor)
      const generalistResponse = await this.executeGeneralistSupervisor(
        message,
        agentConfig,
        onChunk,
      );

      return generalistResponse;
    } catch (error: any) {
      this.logger.error('Error in conversation processing:', error.message);
      const errorMessage =
        'I apologize, but I encountered an issue processing your request. Please try again.';

      if (onChunk) {
        onChunk(errorMessage);
      }

      return errorMessage;
    }
  }

  private async executeGeneralistSupervisor(
    message: string,
    agentConfig: BaseAgentConfig,
    onChunk?: (chunk: string) => void,
  ): Promise<string> {
    this.logger.log('Executing Generalist agent as supervisor');

    try {
      // Get the generalist's decision
      const runnable = await this.generalistAgent.compile(agentConfig);
      const response = await runnable.invoke({
        messages: [new HumanMessage(message)],
      });

      // Check if Generalist wants to delegate to a specialized agent
      if (response?.tool_calls && response.tool_calls.length > 0) {
        const toolCall = response.tool_calls[0];

        if (toolCall.name === 'talkToAgentTool') {
          const { nextTarget, message: agentMessage } = toolCall.args;

          if (onChunk) {
            onChunk(`${response.content}\n\n`);
          }

          // Route to the appropriate specialized agent
          return await this.executeSpecializedAgent(
            nextTarget as AgentName,
            agentMessage || message,
            onChunk,
          );
        }
      }

      // Direct response from Generalist
      const directResponse = response?.content || 'How can I help you today?';

      if (onChunk) {
        onChunk(directResponse);
      }

      return directResponse;
    } catch (error: any) {
      this.logger.error('Error in Generalist supervisor:', error.message);
      const fallbackResponse =
        'I apologize, but I encountered an issue. Let me try to help you directly.';

      if (onChunk) {
        onChunk(fallbackResponse);
      }

      return fallbackResponse;
    }
  }

  private async executeSpecializedAgent(
    agentName: AgentName,
    message: string,
    onChunk?: (chunk: string) => void,
  ): Promise<string> {
    this.logger.log(`Executing specialized agent: ${agentName}`);

    try {
      switch (agentName) {
        case AgentName.DOCUMENT_RAG:
          if (onChunk) {
            onChunk('📄 Using document analysis specialist...\n\n');
            let response = '';
            await this.documentRagAgent.executeStream(
              message,
              (chunk: string) => {
                response += chunk;
                onChunk(chunk);
              },
            );
            return response;
          } else {
            const result = await this.documentRagAgent.execute(message);
            return result.content;
          }

        case AgentName.WEB_SCRAPER:
          if (onChunk) {
            onChunk('🌐 Using web scraping specialist...\n\n');
            let response = '';
            await this.webScraperAgent.executeStream(
              message,
              (chunk: string) => {
                response += chunk;
                onChunk(chunk);
              },
            );
            return response;
          } else {
            const result = await this.webScraperAgent.execute(message);
            return result.content;
          }

        default:
          const errorMsg = `Unknown agent: ${agentName}`;
          this.logger.error(errorMsg);
          if (onChunk) {
            onChunk(errorMsg);
          }
          return errorMsg;
      }
    } catch (error: any) {
      this.logger.error(`Error executing ${agentName}:`, error.message);
      const errorResponse = `I had trouble with the ${agentName} specialist. Let me try a different approach.`;

      if (onChunk) {
        onChunk(errorResponse);
      }

      return errorResponse;
    }
  }
}
