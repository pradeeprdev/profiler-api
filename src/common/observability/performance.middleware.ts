import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import {
  createPerfContext,
  recordRouteTiming,
  runWithPerfContext,
} from './performance.store';

const perfLogger = new Logger('HTTPPerf');

export function correlationPerformanceMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incomingId = req.header('x-correlation-id');
  const ctx = createPerfContext(req.method, req.originalUrl || req.url, incomingId);

  res.setHeader('x-correlation-id', ctx.correlationId);

  const originalWriteHead = res.writeHead.bind(res);
  let headerInjected = false;

  (res as any).writeHead = function patchedWriteHead(
    statusCode: number,
    ...args: any[]
  ) {
    if (!headerInjected) {
      headerInjected = true;
      const elapsedMs = Number(process.hrtime.bigint() - ctx.startNs) / 1e6;
      const serverTiming = [
        `total;dur=${elapsedMs.toFixed(1)}`,
        `auth;dur=${ctx.authDurationMs.toFixed(1)};desc="${ctx.authCacheHit ? 'cache-hit' : 'db'}"`,
        `db;dur=${ctx.dbDurationMs.toFixed(1)};desc="queries-${ctx.dbQueryCount}"`,
      ].join(', ');

      res.setHeader('x-response-time-ms', elapsedMs.toFixed(1));
      res.setHeader('Server-Timing', serverTiming);
    }
    return originalWriteHead(statusCode, ...args);
  };

  res.on('finish', () => {
    const totalMs = Number(process.hrtime.bigint() - ctx.startNs) / 1e6;
    recordRouteTiming(
      req.method,
      req.originalUrl || req.url,
      res.statusCode,
      totalMs,
      ctx.dbDurationMs,
    );

    if (
      totalMs >= 250 ||
      process.env.PERF_LOG_ALL === 'true'
    ) {
      perfLogger.log(
        JSON.stringify({
          correlationId: ctx.correlationId,
          method: ctx.method,
          path: ctx.path.split('?')[0],
          status: res.statusCode,
          totalMs: Number(totalMs.toFixed(1)),
          authMs: Number(ctx.authDurationMs.toFixed(1)),
          authCacheHit: ctx.authCacheHit,
          dbMs: Number(ctx.dbDurationMs.toFixed(1)),
          dbQueries: ctx.dbQueryCount,
        }),
      );
    }
  });

  runWithPerfContext(ctx, () => next());
}
