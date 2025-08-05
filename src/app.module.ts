import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ChatModule } from './chat/chat.module';
import { AppConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { DocumentsModule } from './documents/documents.module';

@Module({
  imports: [AppConfigModule, DatabaseModule, ChatModule, DocumentsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
