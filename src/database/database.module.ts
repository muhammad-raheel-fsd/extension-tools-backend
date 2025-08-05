import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DocumentEntity } from '../common/entities/document.entity';
import { ChatConversationEntity } from '../common/entities/chat-conversation.entity';
import { ChatMessageEntity } from '../common/entities/chat-message.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const config = configService.get('config');
        const dbConfig = config?.database || {
          type: 'sqlite',
          database: 'rag_backend.db',
        };

        return {
          type: dbConfig.type,
          database: dbConfig.database,
          entities: [DocumentEntity, ChatConversationEntity, ChatMessageEntity],
          synchronize: true,
          logging: config?.nodeEnv === 'development',
          ...(dbConfig.type !== 'sqlite' && {
            host: dbConfig.host,
            port: dbConfig.port,
            username: dbConfig.username,
            password: dbConfig.password,
          }),
        };
      },
      inject: [ConfigService],
    }),
  ],
})
export class DatabaseModule {}
