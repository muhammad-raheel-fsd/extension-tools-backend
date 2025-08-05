import { Runnable, RunnableConfig } from '@langchain/core/runnables';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { tool } from '@langchain/core/tools';
import { Injectable, Logger } from '@nestjs/common';
import { BaseAgent, reasoningStep } from '../base/base-agent.abstract';
import {
  AgentName,
  GeneralistTool,
  BaseAgentConfig,
  LangGraphService,
} from '../../services/langgraph.service';

@Injectable()
export class GeneralistAgent extends BaseAgent {
  name = AgentName.GENERALIST;
  logger: Logger = new Logger('GeneralistAgent');

  private readonly generalistToolsDescription = new Map<GeneralistTool, string>(
    [
      [
        GeneralistTool.UPDATE_CHAT_CONTEXT,
        `You can store information in the chat context by using the "${GeneralistTool.UPDATE_CHAT_CONTEXT}" tool. Use this to store important values like conversation state, user preferences, or key information.`,
      ],
    ],
  );

  talkToAgentTool: ReturnType<typeof tool>;

  constructor(private readonly langGraphService: LangGraphService) {
    super();
  }

  buildTalkToAgentTool(availableTargets: AgentName[]) {
    this.talkToAgentTool = tool(this.talkToAgent.bind(this), {
      name: GeneralistTool.TALK_TO_AGENT,
      description:
        'Use this tool when you want to communicate with another specialized agent.',
      schema: {
        type: 'object',
        properties: {
          nextTarget: {
            type: 'string',
            enum: availableTargets,
            description:
              'The name of the target agent you want to talk to. Use the names exactly as mentioned in the descriptions.',
          },
          message: {
            type: 'string',
            description: 'The message or task you want to send to the agent',
          },
        },
        required: ['nextTarget', 'message'],
      },
    });
  }

  updateChatContextTool = tool(this.updateChatContext.bind(this), {
    name: GeneralistTool.UPDATE_CHAT_CONTEXT,
    description:
      'Use this tool to store information in the chat context for later use.',
    schema: {
      type: 'object',
      properties: {
        reasoningStep: {
          type: 'string',
          description: 'A concise explanation of your current action',
        },
        key: {
          type: 'string',
          description:
            'The key to store the value under (e.g., "user.preference", "context.topic")',
        },
        value: {
          type: 'string',
          description: 'The value to store',
        },
      },
      required: ['key', 'value'],
    },
  });

  async compile(agentConfig: BaseAgentConfig): Promise<Runnable> {
    const { llm, availableAgents, assistantName, instructions } = agentConfig;

    if (!llm) {
      throw new Error('LLM is required for GeneralistAgent compilation');
    }

    const promptTemplate = await this.buildPromptTemplate(
      agentConfig,
      assistantName,
      instructions,
      availableAgents as AgentName[],
    );

    this.buildTalkToAgentTool(
      availableAgents.filter(
        (agent) => agent !== GeneralistTool.UPDATE_CHAT_CONTEXT,
      ) as AgentName[],
    );

    // Use a wrapper that handles the tool binding properly
    return {
      invoke: async (input: any) => {
        const messages = input.messages || [];
        const lastMessage = messages[messages.length - 1];
        const userMessage = lastMessage?.content || input.message || '';

        this.logger.log(`Generalist processing: ${userMessage}`);

        // Simple decision logic for now
        const lowerMessage = userMessage.toLowerCase();

        // Check if user provided URLs - delegate to web scraper
        if (
          lowerMessage.includes('http://') ||
          lowerMessage.includes('https://')
        ) {
          return {
            content: `I see you have a URL. Let me use our web scraper specialist to analyze this for you.`,
            tool_calls: [
              {
                name: 'talkToAgentTool',
                args: {
                  nextTarget: AgentName.WEB_SCRAPER,
                  message: userMessage,
                },
              },
            ],
          };
        }

        // Check for document-related keywords
        const documentKeywords = [
          'document',
          'pdf',
          'file',
          'analyze',
          'summary',
          'specification',
          'technical',
          'manual',
          'guide',
          'report',
        ];
        const hasDocumentKeywords = documentKeywords.some((keyword) =>
          lowerMessage.includes(keyword),
        );

        if (hasDocumentKeywords) {
          return {
            content: `This appears to be document-related. Let me consult our document analysis specialist.`,
            tool_calls: [
              {
                name: 'talkToAgentTool',
                args: {
                  nextTarget: AgentName.DOCUMENT_RAG,
                  message: userMessage,
                },
              },
            ],
          };
        }

        // For general conversation, respond directly
        return {
          content: `Hello! I'm your AI assistant. I can help you with general questions, analyze documents, or scrape web content. How can I assist you today?

If you have:
• 📄 Documents or PDFs to analyze - I'll use our document specialist
• 🌐 URLs to scrape and analyze - I'll use our web scraping specialist  
• 💭 General questions - I can help you directly

What would you like to do?`,
          tool_calls: [],
        };
      },
    } as Runnable;
  }

  private talkToAgent(
    {
      nextTarget,
      message,
    }: {
      nextTarget?: AgentName;
      message?: string;
    },
    config: RunnableConfig,
  ) {
    const { availableAgents } = config.configurable as BaseAgentConfig;

    if (nextTarget && !availableAgents.includes(nextTarget)) {
      this.logger.warn('Generalist: Invalid nextTarget selected.');
      return {
        nextTarget: AgentName.GENERALIST,
        message: `Invalid nextTarget selected. Must be one of ${availableAgents.join(', ')}`,
      };
    }

    return { nextTarget, message };
  }

  private async updateChatContext(
    {
      reasoningStep,
      key,
      value,
    }: {
      reasoningStep?: string;
      key: string;
      value: string;
    },
    config: RunnableConfig,
  ) {
    this.logger.log(`Updating chat context: ${key} = ${value}`);

    if (reasoningStep) {
      await this.streamReasoningStep(reasoningStep, config);
    }

    // Get the chat context from the config
    const agentConfig = config.configurable as BaseAgentConfig;
    if (!agentConfig.chatContext) {
      agentConfig.chatContext = {};
    }

    agentConfig.chatContext[key] = value;

    return {
      response: `Successfully stored ${key} = ${value} in chat context`,
      chatContext: agentConfig.chatContext,
    };
  }

  private async buildPromptTemplate(
    agentConfig: BaseAgentConfig,
    assistantName: string,
    instructions?: string,
    availableTargets?: AgentName[],
  ) {
    const availableAgentsDescription =
      availableTargets
        ?.map(
          (agent) =>
            `- ${agent}: ${this.langGraphService.getAgentDescription(agent)}`,
        )
        .join('\n') || 'No specialized agents available';

    const systemPrompt = `You are ${assistantName}, an intelligent conversational AI assistant that acts as an orchestrator for specialized agents.

Your primary role is to:
1. Understand user queries and determine the best approach to help them
2. Decide when to use specialized agents for specific tasks
3. Provide direct responses for general conversation and simple queries
4. Maintain conversation context and continuity

## Available Specialized Agents:
${availableAgentsDescription}

## Guidelines:
- For document-related questions (PDFs, technical specs, uploaded files): Use ${AgentName.DOCUMENT_RAG}
- For web scraping or real-time web information: Use ${AgentName.WEB_SCRAPER}
- For general conversation, explanations, or simple questions: Respond directly
- Store important information using the updateChatContext tool when needed
- Always provide helpful, accurate, and contextually appropriate responses

## Additional Instructions:
${instructions || 'No additional instructions provided.'}

Remember: You are the main interface with the user. Be conversational, helpful, and decide wisely when to delegate to specialized agents versus handling requests yourself.`;

    return this.buildSystemPromptTemplate(
      agentConfig,
      ['messages'],
      systemPrompt,
    );
  }

  // Legacy support methods
  async execute(
    message: string,
    config?: any,
    context?: Record<string, any>,
  ): Promise<any> {
    // This would be implemented for backwards compatibility
    // For now, returning a simple response
    return {
      content: 'Generalist agent executed (legacy mode)',
      agent: this.name,
      metadata: { legacy: true },
    };
  }

  async executeStream(
    message: string,
    onChunk: (chunk: string) => void,
    config?: any,
    context?: Record<string, any>,
  ): Promise<void> {
    // Legacy streaming support
    onChunk('Generalist agent streaming (legacy mode)');
  }
}
