import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MulterModule } from '@nestjs/platform-express';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { DocumentEntity } from '../common/entities/document.entity';
import { WeaviateService } from '../services/weaviate.service';
import { OllamaService } from '../services/ollama.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([DocumentEntity]),
    MulterModule.register({
      dest: './uploads',
    }),
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService, WeaviateService, OllamaService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
