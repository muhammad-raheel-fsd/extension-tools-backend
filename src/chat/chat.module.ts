import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatConversationEntity } from '../common/entities/chat-conversation.entity';
import { ChatMessageEntity } from '../common/entities/chat-message.entity';
import { DocumentRagAgent } from '../agents/document-rag/document-rag.agent';
import { WebScraperAgent } from '../agents/web-scraper/web-scraper.agent';
import { GeneralistAgent } from '../agents/generalist/generalist.agent';
import { LangGraphService } from '../services/langgraph.service';
import { GraphBuilderService } from '../services/graph-builder.service';
import { DocumentsModule } from '../documents/documents.module';
import { ServicesModule } from '../services/services.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ChatConversationEntity, ChatMessageEntity]),
    DocumentsModule,
    ServicesModule,
  ],
  controllers: [ChatController],
  providers: [
    ChatService,
    DocumentRagAgent,
    WebScraperAgent,
    GeneralistAgent,
    LangGraphService,
    GraphBuilderService,
  ],
  exports: [ChatService],
})
export class ChatModule {}
