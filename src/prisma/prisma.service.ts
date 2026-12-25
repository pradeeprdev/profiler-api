import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  getPerfContext,
  recordDbQuery,
} from '../common/observability/performance.store';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log: [{ emit: 'event', level: 'query' }],
    });

    (this as any).$on(
      'query',
      (event: { duration: number; query: string }) => {
        if (event.duration >= Number(process.env.SLOW_QUERY_MS || 150)) {
          const compactSql = event.query.replace(/\s+/g, ' ').slice(0, 180);
          this.logger.warn(
            `Slow SQL (${event.duration}ms): ${compactSql}`,
          );
        }
      },
    );

    const logger = this.logger;
    const extended = this.$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            const start = performance.now();
            try {
              return await query(args);
            } finally {
              const durationMs = performance.now() - start;
              const { isSlow } = recordDbQuery(durationMs);
              if (isSlow) {
                const ctx = getPerfContext();
                logger.warn(
                  `Slow Prisma Op ${model}.${operation} (${durationMs.toFixed(1)}ms) cid=${ctx?.correlationId ?? 'none'}`,
                );
              }
            }
          },
        },
      },
    });

    return new Proxy(this, {
      get(target, prop, receiver) {
        if (prop === 'onModuleInit' || prop === 'onModuleDestroy') {
          return Reflect.get(target, prop, target);
        }
        if (prop in extended) {
          const val = Reflect.get(extended, prop, extended);
          return typeof val === 'function' ? val.bind(extended) : val;
        }
        return Reflect.get(target, prop, receiver);
      },
    });
  }

  async onModuleInit(): Promise<void> {
    if (process.env.DATABASE_URL) {
      await this.$connect();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
