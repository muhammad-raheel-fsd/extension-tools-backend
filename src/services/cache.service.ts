import { Injectable, Logger } from '@nestjs/common';

interface CacheEntry {
  content: string;
  title: string;
  scrapedAt: Date;
}

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);
  private cache = new Map<string, CacheEntry>();
  private readonly CACHE_DURATION = 10 * 60 * 1000; // 10 minutes
  private readonly MAX_CACHE_SIZE = 100; // Maximum number of cached entries

  constructor() {
    // Clean up expired entries every 5 minutes
    setInterval(
      () => {
        this.cleanupExpiredEntries();
      },
      5 * 60 * 1000,
    );
  }

  set(key: string, content: string, title: string): void {
    // Remove oldest entries if cache is full
    if (this.cache.size >= this.MAX_CACHE_SIZE) {
      const oldestKey = this.cache.keys().next().value as string;
      this.cache.delete(oldestKey);
    }

    this.cache.set(key, {
      content,
      title,
      scrapedAt: new Date(),
    });

    this.logger.log(`Cached content for key: ${key}`);
  }

  get(key: string): CacheEntry | null {
    const cached = this.cache.get(key);
    if (
      cached &&
      Date.now() - cached.scrapedAt.getTime() < this.CACHE_DURATION
    ) {
      this.logger.log(`Cache hit for key: ${key}`);
      return cached;
    }

    // Remove expired entry
    if (cached) {
      this.cache.delete(key);
      this.logger.log(`Removed expired cache entry for key: ${key}`);
    }

    return null;
  }

  private cleanupExpiredEntries(): void {
    const now = Date.now();
    let expiredCount = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.scrapedAt.getTime() >= this.CACHE_DURATION) {
        this.cache.delete(key);
        expiredCount++;
      }
    }

    if (expiredCount > 0) {
      this.logger.log(`Cleaned up ${expiredCount} expired cache entries`);
    }
  }

  getCacheStats(): { size: number; maxSize: number; duration: number } {
    return {
      size: this.cache.size,
      maxSize: this.MAX_CACHE_SIZE,
      duration: this.CACHE_DURATION,
    };
  }
}
