import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getAppConfig } from './config/env.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const cfg = getAppConfig();

  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: [cfg.webOrigin, cfg.adminOrigin],
    credentials: true,
  });

  await app.listen(cfg.port);
}
bootstrap();
