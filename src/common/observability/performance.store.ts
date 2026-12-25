import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export interface RequestPerfContext {
  correlationId: string;
  method: string;
  path: string;
  startNs: bigint;
  dbQueryCount: number;
  dbDurationMs: number;
  authDurationMs: number;
  authCacheHit: boolean;
}

interface RouteBucket {
  samples: number[];
  dbSamples: number[];
  count: number;
  errors: number;
  lastUpdatedAt: string;
}

const MAX_SAMPLES_PER_ROUTE = 250;
const SLOW_QUERY_THRESHOLD_MS = Number(process.env.SLOW_QUERY_MS || 150);

const als = new AsyncLocalStorage<RequestPerfContext>();
const routeBuckets = new Map<string, RouteBucket>();
let totalRequests = 0;
let slowQueryCount = 0;

export function createPerfContext(
  method: string,
  path: string,
  incomingCorrelationId?: string | null,
): RequestPerfContext {
  return {
    correlationId:
      incomingCorrelationId && incomingCorrelationId.trim().length > 0
        ? incomingCorrelationId.trim().slice(0, 64)
        : randomUUID(),
    method,
    path,
    startNs: process.hrtime.bigint(),
    dbQueryCount: 0,
    dbDurationMs: 0,
    authDurationMs: 0,
    authCacheHit: false,
  };
}

export function runWithPerfContext<T>(
  ctx: RequestPerfContext,
  fn: () => T,
): T {
  return als.run(ctx, fn);
}

export function getPerfContext(): RequestPerfContext | undefined {
  return als.getStore();
}

export function recordDbQuery(durationMs: number): { isSlow: boolean } {
  const ctx = als.getStore();
  if (ctx) {
    ctx.dbQueryCount += 1;
    ctx.dbDurationMs += durationMs;
  }
  const isSlow = durationMs >= SLOW_QUERY_THRESHOLD_MS;
  if (isSlow) {
    slowQueryCount += 1;
  }
  return { isSlow };
}

export function markAuthTiming(durationMs: number, cacheHit: boolean): void {
  const ctx = als.getStore();
  if (ctx) {
    ctx.authDurationMs = durationMs;
    ctx.authCacheHit = cacheHit;
  }
}

export function normalizeRouteKey(method: string, rawPath: string): string {
  const clean = rawPath.split('?')[0] || '/';
  const normalized = clean
    .replace(
      /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      '/:uuid',
    )
    .replace(/\/c[a-z0-9]{20,}/gi, '/:id')
    .replace(/\/\d+/g, '/:num');
  return `${method.toUpperCase()} ${normalized}`;
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return Number(sorted[idx].toFixed(2));
}

export function recordRouteTiming(
  method: string,
  rawPath: string,
  statusCode: number,
  totalMs: number,
  dbMs: number,
): void {
  totalRequests += 1;
  const key = normalizeRouteKey(method, rawPath);
  let bucket = routeBuckets.get(key);
  if (!bucket) {
    if (routeBuckets.size > 200) {
      const oldestKey = routeBuckets.keys().next().value;
      if (oldestKey) routeBuckets.delete(oldestKey);
    }
    bucket = {
      samples: [],
      dbSamples: [],
      count: 0,
      errors: 0,
      lastUpdatedAt: new Date().toISOString(),
    };
    routeBuckets.set(key, bucket);
  }

  bucket.count += 1;
  if (statusCode >= 500) bucket.errors += 1;
  bucket.lastUpdatedAt = new Date().toISOString();

  bucket.samples.push(totalMs);
  if (bucket.samples.length > MAX_SAMPLES_PER_ROUTE) {
    bucket.samples.shift();
  }
  bucket.dbSamples.push(dbMs);
  if (bucket.dbSamples.length > MAX_SAMPLES_PER_ROUTE) {
    bucket.dbSamples.shift();
  }
}

export function getPerfMetricsSnapshot() {
  const allSamples: number[] = [];
  const routes: Array<{
    route: string;
    count: number;
    errors: number;
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
    dbP95Ms: number;
    lastUpdatedAt: string;
  }> = [];

  for (const [route, bucket] of routeBuckets.entries()) {
    allSamples.push(...bucket.samples);
    routes.push({
      route,
      count: bucket.count,
      errors: bucket.errors,
      p50Ms: percentile(bucket.samples, 50),
      p95Ms: percentile(bucket.samples, 95),
      p99Ms: percentile(bucket.samples, 99),
      dbP95Ms: percentile(bucket.dbSamples, 95),
      lastUpdatedAt: bucket.lastUpdatedAt,
    });
  }

  routes.sort((a, b) => b.p95Ms - a.p95Ms);

  return {
    totalRequests,
    slowQueryCount,
    slowQueryThresholdMs: SLOW_QUERY_THRESHOLD_MS,
    overall: {
      p50Ms: percentile(allSamples, 50),
      p95Ms: percentile(allSamples, 95),
      p99Ms: percentile(allSamples, 99),
    },
    routes: routes.slice(0, 40),
  };
}

export function resetPerfMetricsForTest(): void {
  routeBuckets.clear();
  totalRequests = 0;
  slowQueryCount = 0;
}
