import { CacheService } from './cache.service';

describe('CacheService', () => {
  let cache: CacheService;

  beforeEach(() => {
    delete process.env.REDIS_URL;
    cache = new CacheService();
  });

  afterEach(async () => {
    await cache.onModuleDestroy();
  });

  it('stores, returns hits, and invalidates user-isolated keys', async () => {
    await cache.set('auth:user:u1', { id: 'u1', role: 'MEMBER' }, 60);
    await cache.set('auth:user:u2', { id: 'u2', role: 'ADMIN' }, 60);

    const u1 = await cache.get<{ id: string }>('auth:user:u1');
    const u2 = await cache.get<{ id: string }>('auth:user:u2');
    expect(u1?.id).toBe('u1');
    expect(u2?.id).toBe('u2');

    await cache.invalidateUserAuth('u1');
    expect(await cache.get('auth:user:u1')).toBeNull();
    expect((await cache.get<{ id: string }>('auth:user:u2'))?.id).toBe('u2');
  });

  it('coalesces concurrent stampede misses into a single loader call', async () => {
    let loaderCalls = 0;
    const loader = async () => {
      loaderCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { total: 42 };
    };

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        cache.getOrSet('dash:summary:u9', 30, loader),
      ),
    );

    expect(loaderCalls).toBe(1);
    expect(results.every((r) => r.value.total === 42)).toBe(true);
  });

  it('clears matching prefix entries on role invalidation', async () => {
    await cache.set('role:def:MEMBER', { key: 'MEMBER' }, 60);
    await cache.set('auth:user:u1', { id: 'u1' }, 60);
    await cache.invalidateRole('MEMBER');

    expect(await cache.get('role:def:MEMBER')).toBeNull();
    expect(await cache.get('auth:user:u1')).toBeNull();
  });
});
