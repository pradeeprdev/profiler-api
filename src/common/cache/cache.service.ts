import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const MAX_L1_ENTRIES = 5000;
const CACHE_VERSION = 'v1';

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly l1 = new Map<string, CacheEntry>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private redis: Redis | null = null;
  private redisReady = false;
  private hits = 0;
  private misses = 0;

  constructor() {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (redisUrl) {
      try {
        this.redis = new Redis(redisUrl, {
          maxRetriesPerRequest: 1,
          enableReadyCheck: true,
          lazyConnect: true,
          retryStrategy: (times) => Math.min(times * 250, 5000),
        });
        this.redis.on('ready', () => {
          this.redisReady = true;
          this.logger.log('Redis L2 cache connected');
        });
        this.redis.on('error', (err) => {
          this.redisReady = false;
          this.logger.warn(`Redis cache unavailable, using L1: ${err.message}`);
        });
        this.redis.connect().catch(() => {
          this.redisReady = false;
        });
      } catch (err) {
        this.logger.warn(
          `Redis init skipped: ${err instanceof Error ? err.message : 'error'}`,
        );
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }

  private fullKey(key: string): string {
    return `${CACHE_VERSION}:${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    const fk = this.fullKey(key);
    const now = Date.now();
    const local = this.l1.get(fk);
    if (local) {
      if (local.expiresAt > now) {
        this.hits += 1;
        return local.value as T;
      }
      this.l1.delete(fk);
    }

    if (this.redis && this.redisReady) {
      try {
        const raw = await this.redis.get(fk);
        if (raw) {
          const parsed = JSON.parse(raw) as T;
          this.setL1(fk, parsed, 30);
          this.hits += 1;
          return parsed;
        }
      } catch {
        // Fallback silently on transient Redis failure
      }
    }

    this.misses += 1;
    return null;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const fk = this.fullKey(key);
    this.setL1(fk, value, ttlSeconds);

    if (this.redis && this.redisReady) {
      try {
        await this.redis.set(
          fk,
          JSON.stringify(value),
          'EX',
          Math.max(1, Math.round(ttlSeconds)),
        );
      } catch {
        // Ignore transient L2 write error
      }
    }
  }

  /**
   * Stampede-protected read-through cache. Coalesces concurrent misses for the same key.
   */
  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; cacheHit: boolean }> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return { value: cached, cacheHit: true };
    }

    const fk = this.fullKey(key);
    const existingFlight = this.inflight.get(fk);
    if (existingFlight) {
      const val = (await existingFlight) as T;
      return { value: val, cacheHit: true };
    }

    const promise = (async () => {
      try {
        const fresh = await loader();
        if (fresh !== null && fresh !== undefined) {
          await this.set(key, fresh, ttlSeconds);
        }
        return fresh;
      } finally {
        this.inflight.delete(fk);
      }
    })();

    this.inflight.set(fk, promise);
    const value = await promise;
    return { value, cacheHit: false };
  }

  async del(key: string): Promise<void> {
    const fk = this.fullKey(key);
    this.l1.delete(fk);
    if (this.redis && this.redisReady) {
      await this.redis.del(fk).catch(() => undefined);
    }
  }

  async delByPrefix(prefix: string): Promise<void> {
    const fkPrefix = this.fullKey(prefix);
    for (const k of Array.from(this.l1.keys())) {
      if (k.startsWith(fkPrefix)) {
        this.l1.delete(k);
      }
    }
    if (this.redis && this.redisReady) {
      try {
        const keys = await this.redis.keys(`${fkPrefix}*`);
        if (keys.length > 0) {
          await this.redis.del(...keys);
        }
      } catch {
        // Ignore prefix scan failure
      }
    }
  }

  async invalidateUserAuth(userId: string): Promise<void> {
    await this.del(`auth:user:${userId}`);
  }

  async invalidateUserData(userId: string): Promise<void> {
    await Promise.all([
      this.del(`dash:summary:${userId}`),
      this.del(`profile:me:${userId}`),
      this.delByPrefix(`prod:domains:${userId}`),
      this.delByPrefix(`prod:projects:${userId}`),
    ]);
  }

  async invalidateRole(roleKey: string): Promise<void> {
    await Promise.all([
      this.del(`role:def:${roleKey}`),
      this.delByPrefix('auth:user:'),
    ]);
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      l1Entries: this.l1.size,
      l2RedisConnected: this.redisReady,
      hits: this.hits,
      misses: this.misses,
      hitRatePct: total > 0 ? Math.round((this.hits / total) * 1000) / 10 : 0,
    };
  }

  private setL1(fk: string, value: unknown, ttlSeconds: number): void {
    if (this.l1.size >= MAX_L1_ENTRIES && !this.l1.has(fk)) {
      const oldestKey = this.l1.keys().next().value;
      if (oldestKey) this.l1.delete(oldestKey);
    }
    this.l1.set(fk, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }
}
