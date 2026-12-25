import { Controller, Get } from '@nestjs/common';
import { CacheService } from './common/cache/cache.service';
import { Public } from './common/decorators/public.decorator';
import { getPerfMetricsSnapshot } from './common/observability/performance.store';

@Controller('health')
export class HealthController {
  constructor(private readonly cache: CacheService) {}

  @Public()
  @Get()
  check() {
    return { status: 'ok', service: 'profiler-api' };
  }

  @Public()
  @Get('metrics')
  metrics() {
    return {
      service: 'profiler-api',
      timestamp: new Date().toISOString(),
      latency: getPerfMetricsSnapshot(),
      cache: this.cache.getStats(),
    };
  }
}
