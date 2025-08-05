import { Module } from '@nestjs/common';
import { CacheService } from './cache.service';
import { OllamaService } from './ollama.service';
import { WeaviateService } from './weaviate.service';
import { LangGraphService } from './langgraph.service';

@Module({
  providers: [CacheService, OllamaService, WeaviateService, LangGraphService],
  exports: [CacheService, OllamaService, WeaviateService, LangGraphService],
})
export class ServicesModule {}
