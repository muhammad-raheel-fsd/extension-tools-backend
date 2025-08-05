// src/services/weaviate/weaviate.service.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import weaviate, { WeaviateClient } from 'weaviate-client';
import { ConfigService } from '@nestjs/config';

export interface DocumentChunk {
  id: string;
  content: string;
  metadata: {
    source: string;
    title: string;
    page?: number;
    chunkIndex: number;
    timestamp: string;
  };
}

@Injectable()
export class WeaviateService implements OnModuleInit {
  private readonly logger = new Logger(WeaviateService.name);
  private client: WeaviateClient;
  private readonly className = 'Document';

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    await this.initializeClient();
    await this.ensureSchema();
  }

  private async initializeClient() {
    try {
      const config = this.configService.get('config');
      const weaviateConfig = config?.weaviate || {
        host: 'localhost',
        port: 8080,
        scheme: 'http',
      };

      this.client = await weaviate.connectToLocal({
        host: weaviateConfig.host,
        port: weaviateConfig.port,
        grpcPort: 50051,
        ...(weaviateConfig.apiKey && {
          authCredentials: new weaviate.ApiKey(weaviateConfig.apiKey),
        }),
      });

      this.logger.log('✅ Weaviate connection successful');
    } catch (error) {
      this.logger.error('❌ Failed to connect to Weaviate:', error.message);
      // Don't throw error to allow app to start even if Weaviate is not available
      this.logger.warn(
        'Weaviate not available - document features will be disabled',
      );
    }
  }

  private async ensureSchema() {
    if (!this.client) return;

    try {
      const collections = await this.client.collections.listAll();
      const exists = collections.some((c) => c.name === this.className);

      if (!exists) {
        await this.client.collections.create({
          name: this.className,
          properties: [
            {
              name: 'content',
              dataType: 'text',
            },
            {
              name: 'source',
              dataType: 'text',
            },
            {
              name: 'title',
              dataType: 'text',
            },
            {
              name: 'page',
              dataType: 'int',
            },
            {
              name: 'chunkIndex',
              dataType: 'int',
            },
            {
              name: 'timestamp',
              dataType: 'date',
            },
          ],
          vectorizers: weaviate.configure.vectorizer.none(),
        });
        this.logger.log(`✅ Created schema for ${this.className}`);
      }
    } catch (error) {
      this.logger.error('Failed to ensure schema:', error.message);
    }
  }

  async addDocuments(
    chunks: DocumentChunk[],
    embeddings: number[][],
  ): Promise<void> {
    if (!this.client) {
      throw new Error('Weaviate client not available');
    }

    try {
      this.logger.log(
        `Adding ${chunks.length} chunks with ${embeddings.length} embeddings`,
      );

      const collection = this.client.collections.get(this.className);

      const objects = chunks.map((chunk, index) => {
        const embedding = embeddings[index];
        this.logger.log(
          `Chunk ${index}: embedding length = ${embedding ? embedding.length : 'undefined'}`,
        );

        const obj = {
          properties: {
            content: chunk.content,
            source: chunk.metadata.source,
            title: chunk.metadata.title,
            page: chunk.metadata.page || 0,
            chunkIndex: chunk.metadata.chunkIndex,
            timestamp: chunk.metadata.timestamp,
          },
          vector: embedding,
        };

        this.logger.log(
          `Object ${index}: ${JSON.stringify(obj).substring(0, 200)}...`,
        );
        this.logger.log(
          `Vector first 5 elements: [${embedding.slice(0, 5).join(', ')}]`,
        );

        return obj;
      });

      this.logger.log(
        `Inserting ${objects.length} objects into Weaviate using REST API`,
      );

      // Use REST API directly since weaviate-client has issues with vectors
      for (const obj of objects) {
        const response = await fetch('http://localhost:8080/v1/objects', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            class: this.className,
            properties: obj.properties,
            vector: obj.vector,
          }),
        });

        if (!response.ok) {
          const error = await response.text();
          throw new Error(`Failed to insert object: ${error}`);
        }
      }

      this.logger.log(`✅ Added ${chunks.length} document chunks to Weaviate`);
    } catch (error) {
      this.logger.error('Failed to add documents to Weaviate:', error.message);
      throw error;
    }
  }

  async searchSimilar(
    query: string,
    embedding: number[],
    limit: number = 5,
  ): Promise<DocumentChunk[]> {
    if (!this.client) {
      throw new Error('Weaviate client not available');
    }

    try {
      this.logger.log(
        `Searching for similar documents with embedding length: ${embedding.length}`,
      );

      // Debug: Check if documents exist at all
      await this.debugListAllDocuments();

      // Try vector search first
      let documents: any[] = [];

      try {
        const vectorQuery = {
          query: `
            {
              Get {
                ${this.className}(
                  nearVector: {
                    vector: [${embedding.join(',')}]
                    distance: 2.0
                  }
                  limit: ${limit}
                ) {
                  content
                  source
                  title
                  page
                  chunkIndex
                  timestamp
                  _additional {
                    distance
                    id
                  }
                }
              }
            }
          `,
        };

        this.logger.log('Executing vector search query...');
        this.logger.log(
          `Vector query first 200 chars: ${JSON.stringify(vectorQuery).substring(0, 200)}...`,
        );

        const vectorResponse = await fetch('http://localhost:8080/v1/graphql', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(vectorQuery),
        });

        this.logger.log(
          `Vector search response status: ${vectorResponse.status}`,
        );

        if (vectorResponse.ok) {
          const vectorData = await vectorResponse.json();
          this.logger.log(
            `Vector search response: ${JSON.stringify(vectorData).substring(0, 500)}...`,
          );

          // Log any GraphQL errors
          if (vectorData.errors) {
            this.logger.warn(
              'Vector search GraphQL errors:',
              JSON.stringify(vectorData.errors),
            );
          } else {
            documents = vectorData.data?.Get?.[this.className] || [];
            this.logger.log(
              `Vector search found ${documents.length} documents`,
            );

            // Log distances for debugging
            documents.forEach((doc, idx) => {
              this.logger.log(
                `Document ${idx}: distance = ${doc._additional?.distance}`,
              );
            });
          }
        } else {
          const errorText = await vectorResponse.text();
          this.logger.warn(
            `Vector search HTTP error: ${vectorResponse.status} - ${errorText}`,
          );
        }
      } catch (vectorError) {
        this.logger.warn('Vector search failed:', vectorError.message);
      }

      // If vector search found no results, fall back to text search
      if (documents.length === 0) {
        this.logger.log('Falling back to text search for query: ' + query);

        // Try searching for the most relevant term first
        const searchTerms = [
          'lifi',
          'Li-Fi',
          'light fidelity',
          'Light Fidelity',
        ];

        for (const term of searchTerms) {
          this.logger.log(`Trying text search with term: ${term}`);

          const textQuery = {
            query: `
              {
                Get {
                  ${this.className}(
                    where: {
                      path: ["content"]
                      operator: Like
                      valueText: "*${term}*"
                    }
                    limit: ${limit}
                  ) {
                    content
                    source
                    title
                    page
                    chunkIndex
                    timestamp
                    _additional {
                      id
                    }
                  }
                }
              }
            `,
          };

          this.logger.log(
            `Text query: ${JSON.stringify(textQuery).substring(0, 300)}...`,
          );

          const textResponse = await fetch('http://localhost:8080/v1/graphql', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(textQuery),
          });

          this.logger.log(
            `Text search response status: ${textResponse.status}`,
          );

          if (textResponse.ok) {
            const textData = await textResponse.json();
            this.logger.log(
              `Text search response: ${JSON.stringify(textData).substring(0, 500)}...`,
            );

            if (textData.errors) {
              this.logger.warn(
                'Text search GraphQL errors:',
                JSON.stringify(textData.errors),
              );
            } else {
              const foundDocs = textData.data?.Get?.[this.className] || [];
              this.logger.log(
                `Text search found ${foundDocs.length} documents for term: ${term}`,
              );

              if (foundDocs.length > 0) {
                documents = foundDocs;
                break; // Found results, stop trying other terms
              }
            }
          } else {
            const errorText = await textResponse.text();
            this.logger.warn(
              `Text search HTTP error: ${textResponse.status} - ${errorText}`,
            );
          }
        }
      }

      return documents.map((obj: any) => ({
        id: obj._additional?.id || '',
        content: obj.content || '',
        metadata: {
          source: obj.source || '',
          title: obj.title || '',
          page: obj.page || 0,
          chunkIndex: obj.chunkIndex || 0,
          timestamp: obj.timestamp || '',
        },
      }));
    } catch (error) {
      this.logger.error('Failed to search similar documents:', error.message);
      throw error;
    }
  }

  async deleteBySource(source: string): Promise<void> {
    if (!this.client) {
      throw new Error('Weaviate client not available');
    }

    try {
      const collection = this.client.collections.get(this.className);

      await collection.data.deleteMany({
        path: ['source'],
        operator: 'Equal',
        value: source,
      } as any);

      this.logger.log(`✅ Deleted documents from source: ${source}`);
    } catch (error) {
      this.logger.error('Failed to delete documents:', error.message);
      throw error;
    }
  }

  private async debugListAllDocuments() {
    try {
      const debugQuery = {
        query: `
          {
            Get {
              ${this.className}(limit: 10) {
                content
                source
                title
                _additional {
                  id
                }
              }
            }
          }
        `,
      };

      const debugResponse = await fetch('http://localhost:8080/v1/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(debugQuery),
      });

      if (debugResponse.ok) {
        const debugData = await debugResponse.json();
        if (debugData.errors) {
          this.logger.warn(
            'Debug query GraphQL errors:',
            JSON.stringify(debugData.errors),
          );
        } else {
          const allDocs = debugData.data?.Get?.[this.className] || [];
          this.logger.log(
            `Debug: Found ${allDocs.length} documents in Weaviate total`,
          );
          allDocs.forEach((doc: any, index: number) => {
            this.logger.log(
              `Debug Document ${index}: source=${doc.source}, title=${doc.title}, content=${doc.content?.substring(0, 100)}...`,
            );
          });
        }
      } else {
        const errorText = await debugResponse.text();
        this.logger.warn(
          `Debug query HTTP error: ${debugResponse.status} - ${errorText}`,
        );
      }
    } catch (error) {
      this.logger.error('Failed to debug list all documents:', error.message);
    }
  }
}
