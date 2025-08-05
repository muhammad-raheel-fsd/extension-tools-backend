import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DocumentEntity } from '../common/entities/document.entity';
import { WeaviateService } from '../services/weaviate.service';
import { OllamaService } from '../services/ollama.service';
import { FileProcessorUtil } from '../utils/file-processor.util';
import { TextSplitterUtil } from '../utils/text-splitter.util';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);
  private readonly uploadDir = './uploads';

  constructor(
    @InjectRepository(DocumentEntity)
    private readonly documentRepository: Repository<DocumentEntity>,
    private readonly weaviateService: WeaviateService,
    private readonly ollamaService: OllamaService,
  ) {
    this.ensureUploadDirectory();
  }

  private ensureUploadDirectory(): void {
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
      this.logger.log(`Created upload directory: ${this.uploadDir}`);
    }
  }

  async uploadDocument(file: Express.Multer.File): Promise<DocumentEntity> {
    const filename = `${uuidv4()}-${file.originalname}`;
    const filepath = path.join(this.uploadDir, filename);

    // Save file to disk
    fs.writeFileSync(filepath, file.buffer);

    // Create document entity
    const document = this.documentRepository.create({
      filename,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      path: filepath,
      status: 'pending',
    });

    await this.documentRepository.save(document);

    // Process document asynchronously
    this.processDocument(document).catch((error) => {
      this.logger.error(
        `Failed to process document ${document.id}:`,
        error.message,
      );
      // Update document status to failed
      this.documentRepository.update(document.id, {
        status: 'failed',
        errorMessage: error.message,
      });
    });

    return document;
  }

  private async processDocument(document: DocumentEntity): Promise<void> {
    try {
      this.logger.log(`Processing document: ${document.filename}`);

      // Extract text content
      const content = await FileProcessorUtil.extractText(document.path);

      // Update document with content
      await this.documentRepository.update(document.id, {
        content,
        status: 'processing',
      });

      // Split text into chunks
      const chunks = TextSplitterUtil.splitText(content);

      // Generate embeddings for chunks
      const embeddings = await this.generateEmbeddings(chunks);

      // Store chunks in Weaviate
      await this.storeChunks(document, chunks, embeddings);

      // Update document status
      await this.documentRepository.update(document.id, {
        status: 'completed',
        chunksCount: chunks.length,
      });

      this.logger.log(
        `✅ Document processed successfully: ${document.filename} (${chunks.length} chunks)`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to process document ${document.id}:`,
        error.message,
      );

      await this.documentRepository.update(document.id, {
        status: 'failed',
        errorMessage: error.message,
      });

      throw error;
    }
  }

  private async generateEmbeddings(chunks: string[]): Promise<number[][]> {
    const embeddings: number[][] = [];

    this.logger.log(`Generating embeddings for ${chunks.length} chunks`);

    for (const chunk of chunks) {
      try {
        this.logger.log(
          `Generating embedding for chunk: ${chunk.substring(0, 50)}...`,
        );
        const embedding = await this.ollamaService.generateEmbedding(chunk);
        this.logger.log(
          `Generated embedding with ${embedding.length} dimensions`,
        );
        embeddings.push(embedding);
      } catch (error) {
        this.logger.error('Failed to generate embedding:', error.message);
        throw error;
      }
    }

    this.logger.log(`Generated ${embeddings.length} embeddings total`);
    return embeddings;
  }

  private async storeChunks(
    document: DocumentEntity,
    chunks: string[],
    embeddings: number[][],
  ): Promise<void> {
    const documentChunks = chunks.map((chunk, index) => ({
      id: `${document.id}-chunk-${index}`,
      content: chunk,
      metadata: {
        source: document.filename,
        title: document.originalName,
        chunkIndex: index,
        timestamp: new Date().toISOString(),
      },
    }));

    await this.weaviateService.addDocuments(documentChunks, embeddings);
  }

  async listDocuments(): Promise<DocumentEntity[]> {
    return this.documentRepository.find({
      order: { createdAt: 'DESC' },
    });
  }

  async findById(id: string): Promise<DocumentEntity | null> {
    return this.documentRepository.findOne({ where: { id } });
  }

  async deleteDocument(id: string): Promise<void> {
    const document = await this.findById(id);

    if (!document) {
      throw new Error('Document not found');
    }

    // Delete from Weaviate
    try {
      await this.weaviateService.deleteBySource(document.filename);
    } catch (error) {
      this.logger.warn(
        `Failed to delete document from Weaviate: ${error.message}`,
      );
    }

    // Delete file from disk
    try {
      if (fs.existsSync(document.path)) {
        fs.unlinkSync(document.path);
        this.logger.log(`Deleted file: ${document.path}`);
      }
    } catch (error) {
      this.logger.warn(`Failed to delete file: ${error.message}`);
    }

    // Delete from database
    await this.documentRepository.delete(id);

    this.logger.log(`Document deleted: ${document.filename}`);
  }

  async searchDocuments(query: string, limit: number = 5): Promise<any[]> {
    try {
      // Generate embedding for query
      const queryEmbedding = await this.ollamaService.generateEmbedding(query);

      // Search in Weaviate
      const results = await this.weaviateService.searchSimilar(
        query,
        queryEmbedding,
        limit,
      );

      return results;
    } catch (error) {
      this.logger.error('Failed to search documents:', error.message);
      throw error;
    }
  }
}
