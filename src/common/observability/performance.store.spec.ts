import {
  createPerfContext,
  getPerfContext,
  getPerfMetricsSnapshot,
  normalizeRouteKey,
  percentile,
  recordDbQuery,
  recordRouteTiming,
  resetPerfMetricsForTest,
  runWithPerfContext,
} from './performance.store';

describe('PerformanceStore', () => {
  beforeEach(() => {
    resetPerfMetricsForTest();
  });

  it('tracks correlation IDs and SQL query durations per ALS request context', async () => {
    const ctx = createPerfContext('POST', '/api/v1/auth/login', 'cid-test-123');

    await runWithPerfContext(ctx, async () => {
      expect(getPerfContext()?.correlationId).toBe('cid-test-123');
      recordDbQuery(12.5);
      recordDbQuery(180); // >= 150ms slow threshold
      expect(getPerfContext()?.dbQueryCount).toBe(2);
      expect(getPerfContext()?.dbDurationMs).toBe(192.5);
    });
  });

  it('computes p50, p95, p99 percentiles accurately', () => {
    const samples = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(samples, 50)).toBe(50);
    expect(percentile(samples, 95)).toBe(95);
    expect(percentile(samples, 99)).toBe(99);
  });

  it('normalizes IDs and aggregates route metrics', () => {
    expect(
      normalizeRouteKey('GET', '/api/v1/portfolios/cmxuulglp002h8olilyqr3z1j?x=1'),
    ).toBe('GET /api/v1/portfolios/:id');

    recordRouteTiming('POST', '/api/v1/auth/login', 200, 120, 45);
    recordRouteTiming('POST', '/api/v1/auth/login', 200, 240, 80);

    const snapshot = getPerfMetricsSnapshot();
    expect(snapshot.totalRequests).toBe(2);
    expect(snapshot.overall.p95Ms).toBe(240);
    expect(snapshot.routes[0]?.route).toBe('POST /api/v1/auth/login');
  });
});
