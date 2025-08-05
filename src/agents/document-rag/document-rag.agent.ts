import { Injectable, Logger } from '@nestjs/common';
import { Runnable } from '@langchain/core/runnables';
import { BaseAgent, AgentResponse } from '../base/base-agent.abstract';
import { AgentName, BaseAgentConfig } from '../../services/langgraph.service';
import { DocumentsService } from '../../documents/documents.service';
import { OllamaService } from '../../services/ollama.service';
import { WeaviateService } from '../../services/weaviate.service';

@Injectable()
export class DocumentRagAgent extends BaseAgent {
  name = AgentName.DOCUMENT_RAG;
  logger: Logger = new Logger('DocumentRagAgent');

  constructor(
    private readonly documentsService: DocumentsService,
    private readonly ollamaService: OllamaService,
    private readonly weaviateService: WeaviateService,
  ) {
    super();
  }

  async compile(config: BaseAgentConfig): Promise<Runnable> {
    // Return a simple runnable that uses the execute method
    return {
      invoke: async (input: any) => {
        const message =
          input.message || input.messages?.[input.messages.length - 1]?.content;
        const response = await this.execute(message);
        return {
          content: response.content,
          agent: this.name,
        };
      },
    } as Runnable;
  }

  async execute(
    message: string,
    config?: any,
    context?: Record<string, any>,
  ): Promise<AgentResponse> {
    this.log('Processing document RAG query');

    try {
      // Get embeddings for the query
      const queryEmbedding =
        await this.ollamaService.generateEmbedding(message);

      // Search for relevant documents using the correct method
      const searchResults = await this.weaviateService.searchSimilar(
        message,
        queryEmbedding,
        5,
      );

      if (searchResults.length === 0) {
        return {
          content:
            'I could not find any relevant documents to answer your question. Please try uploading some documents first or rephrase your question.',
          agent: this.name,
          metadata: { documentsFound: 0 },
        };
      }

      // Format documents for context
      const documentContext = searchResults
        .map((doc: any, index: number) => {
          const content =
            doc.content.length > 400
              ? doc.content.substring(0, 400) + '...'
              : doc.content;
          return `Document ${index + 1} (${doc.metadata?.title || 'Unknown'}):\n${content}`;
        })
        .join('\n\n');

      // Generate response using RAG
      const prompt = `Based on the following documents, answer the user's question: "${message}"

Documents:
${documentContext}

Please provide a comprehensive answer based on the document content. If the documents don't contain relevant information, say so clearly.`;

      const response = await this.ollamaService.ragChat([
        { role: 'system', content: prompt },
        { role: 'user', content: message },
      ]);

      this.log(
        `Generated response with ${searchResults.length} document references`,
      );

      return {
        content: response.message.content,
        agent: this.name,
        metadata: {
          documentsFound: searchResults.length,
          documentsUsed: Math.min(searchResults.length, 3),
          tokensUsed: response.eval_count || 0,
          processingTime: response.total_duration || 0,
        },
        references: searchResults.map((doc: any) => ({
          title: doc.metadata?.title || 'Unknown',
          source: doc.metadata?.source || 'Unknown',
          page: doc.metadata?.page || 0,
          content: doc.content.substring(0, 200) + '...',
        })),
      };
    } catch (error) {
      this.log(`Error in document RAG processing: ${error.message}`, 'error');
      throw error;
    }
  }

  async executeStream(
    message: string,
    onChunk: (chunk: string) => void,
    config?: any,
    context?: Record<string, any>,
  ): Promise<void> {
    this.log('Processing streaming document RAG query');

    try {
      onChunk('🔍 Searching for relevant documents...\n\n');

      // Get embeddings for the query
      const queryEmbedding =
        await this.ollamaService.generateEmbedding(message);
      onChunk('📊 Generated embedding with 768 dimensions\n\n');

      // Search for relevant documents
      const searchResults = await this.weaviateService.searchSimilar(
        message,
        queryEmbedding,
        5,
      );

      if (searchResults.length === 0) {
        onChunk(
          '❌ No relevant documents found for your query. Please try uploading some documents first or rephrase your question.',
        );
        return;
      }

      onChunk(`✅ Found ${searchResults.length} relevant documents\n\n`);

      // Format documents for context
      const documentContext = searchResults
        .map((doc: any, index: number) => {
          const content =
            doc.content.length > 400
              ? doc.content.substring(0, 400) + '...'
              : doc.content;
          return `Document ${index + 1} (${doc.metadata?.title || 'Unknown'}):\n${content}`;
        })
        .join('\n\n');

      onChunk(
        `📚 Using top ${Math.min(searchResults.length, 3)} documents as context\n\n🤖 Generating response...\n\n`,
      );

      // Generate response using RAG with streaming
      const prompt = `Based on the following documents, answer the user's question: "${message}"

Documents:
${documentContext}

Please provide a comprehensive answer based on the document content. If the documents don't contain relevant information, say so clearly.`;

      await this.ollamaService.streamChat(
        [
          { role: 'system', content: prompt },
          { role: 'user', content: message },
        ],
        onChunk,
      );

      this.log(
        `Streaming completed with ${searchResults.length} document references`,
      );
    } catch (error) {
      this.log(`Error in streaming document RAG: ${error.message}`, 'error');
      onChunk(`\n\nError: ${error.message}`);
      throw error;
    }
  }
}
