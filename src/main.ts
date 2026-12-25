import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import compression from 'compression';
import * as express from 'express';
import { AppModule } from './app.module';
import { correlationPerformanceMiddleware } from './common/observability/performance.middleware';
import { getAppConfig } from './config/env.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const cfg = getAppConfig();

  app.use(correlationPerformanceMiddleware);
  app.use(compression({ threshold: 1024 }));
  app.use(express.json({ limit: '16mb' }));
  app.use(express.urlencoded({ limit: '16mb', extended: true }));
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: [cfg.webOrigin, cfg.adminOrigin],
    credentials: true,
    exposedHeaders: ['x-correlation-id', 'x-response-time-ms', 'Server-Timing'],
  });

  const httpServer = app.getHttpServer();
  if (httpServer && typeof httpServer.keepAliveTimeout === 'number') {
    httpServer.keepAliveTimeout = 65000;
    httpServer.headersTimeout = 66000;
  }

  await app.listen(cfg.port);
}
bootstrap();
