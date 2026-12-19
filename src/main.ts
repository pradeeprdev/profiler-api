import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import * as express from 'express';
import { AppModule } from './app.module';
import { getAppConfig } from './config/env.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const cfg = getAppConfig();

  app.use(express.json({ limit: '16mb' }));
  app.use(express.urlencoded({ limit: '16mb', extended: true }));
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: [cfg.webOrigin, cfg.adminOrigin],
    credentials: true,
  });

  await app.listen(cfg.port);
}
bootstrap();
