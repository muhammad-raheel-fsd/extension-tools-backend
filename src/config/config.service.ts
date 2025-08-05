// src/config/config.service.ts
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService) {}

  get nodeEnv(): string {
    return this.configService.get<string>('config.nodeEnv') || 'development';
  }

  get port(): number {
    return this.configService.get<number>('config.port') || 3000;
  }

  get appConfig() {
    return this.configService.get('config');
  }

  get database() {
    return this.configService.get('config.database');
  }

  get ollama() {
    return this.configService.get('config.ollama');
  }

  get weaviate() {
    return this.configService.get('config.weaviate');
  }

  get upload() {
    return this.configService.get('config.upload');
  }

  get security() {
    return this.configService.get('config.security');
  }

  get logging() {
    return this.configService.get('config.logging');
  }

  get isDevelopment(): boolean {
    return this.nodeEnv === 'development';
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }
}
