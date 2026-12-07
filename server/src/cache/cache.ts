import { Redis } from 'ioredis';

export interface CacheStats {
  driver: 'redis' | 'memory';
  hits: number;
  misses: number;
  keys: number;
}

export interface CacheStore {
  readonly driver: 'redis' | 'memory';
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  invalidatePrefix(prefix: string): Promise<number>;
  stats(): Promise<CacheStats>;
  close(): Promise<void>;
}

interface MemoryEntry {
  value: unknown;
  expiresAt: number;
}

export class MemoryCacheStore implements CacheStore {
  readonly driver = 'memory' as const;
  private store = new Map<string, MemoryEntry>();
  private hits = 0;
  private misses = 0;

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.misses++;
      return null;
    }
    this.hits++;
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const expiresAt = Date.now() + Math.max(1, ttlSeconds) * 1000;
    this.store.set(key, { value, expiresAt });
  }

  async invalidatePrefix(prefix: string): Promise<number> {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed++;
      }
    }
    return removed;
  }

  async stats(): Promise<CacheStats> {
    const now = Date.now();
    for (const [k, v] of this.store.entries()) {
      if (now > v.expiresAt) this.store.delete(k);
    }
    return {
      driver: 'memory',
      hits: this.hits,
      misses: this.misses,
      keys: this.store.size,
    };
  }

  async close(): Promise<void> {
    this.store.clear();
  }
}

export class RedisCacheStore implements CacheStore {
  readonly driver = 'redis' as const;
  private client: Redis;
  private hits = 0;
  private misses = 0;

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    this.client.on('error', () => {
      // Non-fatal: cache degrades cleanly to DB reads if Redis is temporarily unavailable
    });
  }

  private async ensureReady(): Promise<boolean> {
    if (this.client.status === 'ready') return true;
    try {
      if (this.client.status === 'wait') {
        await this.client.connect();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!(await this.ensureReady())) {
      this.misses++;
      return null;
    }
    try {
      const raw = await this.client.get(key);
      if (!raw) {
        this.misses++;
        return null;
      }
      this.hits++;
      return JSON.parse(raw) as T;
    } catch {
      this.misses++;
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (!(await this.ensureReady())) return;
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', Math.max(1, Math.round(ttlSeconds)));
    } catch {
      // Ignore cache write errors
    }
  }

  async invalidatePrefix(prefix: string): Promise<number> {
    if (!(await this.ensureReady())) return 0;
    try {
      let cursor = '0';
      let removed = 0;
      do {
        const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          removed += await this.client.del(...keys);
        }
      } while (cursor !== '0');
      return removed;
    } catch {
      return 0;
    }
  }

  async stats(): Promise<CacheStats> {
    let keys = 0;
    if (await this.ensureReady()) {
      try {
        keys = await this.client.dbsize();
      } catch {
        keys = 0;
      }
    }
    return {
      driver: 'redis',
      hits: this.hits,
      misses: this.misses,
      keys,
    };
  }

  async close(): Promise<void> {
    await this.client.quit().catch(() => {
      this.client.disconnect();
    });
  }
}

export function createCacheStore(redisUrl: string | undefined = process.env.REDIS_URL): CacheStore {
  if (redisUrl && redisUrl.trim()) {
    return new RedisCacheStore(redisUrl.trim());
  }
  return new MemoryCacheStore();
}
