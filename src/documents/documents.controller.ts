import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiConsumes,
} from '@nestjs/swagger';
import * as multer from 'multer';
import { DocumentsService } from './documents.service';

@ApiTags('Documents')
@Controller('documents')
export class DocumentsController {
  private readonly logger = new Logger(DocumentsController.name);

  constructor(private readonly documentsService: DocumentsService) {}

  @Post('upload')
  @ApiOperation({ summary: 'Upload a document for processing' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'Document uploaded successfully' })
  @ApiResponse({ status: 400, description: 'Invalid file or file type' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: {
        fileSize: 10 * 1024 * 1024, // 10MB
      },
      fileFilter: (req, file, callback) => {
        const allowedTypes = [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/plain',
          'text/markdown',
        ];
        if (allowedTypes.includes(file.mimetype)) {
          callback(null, true);
        } else {
          callback(
            new BadRequestException(
              'Invalid file type. Only PDF, DOCX, TXT, and MD files are allowed.',
            ),
            false,
          );
        }
      },
    }),
  )
  async uploadDocument(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<any> {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    this.logger.log(`Uploading document: ${file.originalname}`);

    try {
      const document = await this.documentsService.uploadDocument(file);

      return {
        message: 'Document uploaded successfully',
        document: {
          id: document.id,
          filename: document.filename,
          originalName: document.originalName,
          status: document.status,
          size: document.size,
          chunksCount: document.chunksCount,
          createdAt: document.createdAt,
        },
      };
    } catch (error: any) {
      this.logger.error('Failed to upload document:', error.message);
      throw new BadRequestException(
        'Failed to upload document: ' + error.message,
      );
    }
  }

  @Get()
  @ApiOperation({ summary: 'List all documents' })
  @ApiResponse({ status: 200, description: 'Documents retrieved successfully' })
  async listDocuments(): Promise<any> {
    const documents = await this.documentsService.listDocuments();

    return {
      documents: documents.map((doc) => ({
        id: doc.id,
        filename: doc.filename,
        originalName: doc.originalName,
        status: doc.status,
        size: doc.size,
        chunksCount: doc.chunksCount,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      })),
    };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a document' })
  @ApiResponse({ status: 200, description: 'Document deleted successfully' })
  @ApiResponse({ status: 404, description: 'Document not found' })
  async deleteDocument(@Param('id') id: string): Promise<any> {
    const document = await this.documentsService.findById(id);

    if (!document) {
      throw new NotFoundException('Document not found');
    }

    await this.documentsService.deleteDocument(id);

    return {
      message: 'Document deleted successfully',
      documentId: id,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get document details' })
  @ApiResponse({
    status: 200,
    description: 'Document details retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Document not found' })
  async getDocument(@Param('id') id: string): Promise<any> {
    const document = await this.documentsService.findById(id);

    if (!document) {
      throw new NotFoundException('Document not found');
    }

    return {
      document: {
        id: document.id,
        filename: document.filename,
        originalName: document.originalName,
        status: document.status,
        size: document.size,
        chunksCount: document.chunksCount,
        content: document.content,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      },
    };
  }
}
