import { Module } from '@nestjs/common';
import { AdminPortfolioTemplatesController } from './admin-portfolio-templates.controller';

@Module({
  controllers: [AdminPortfolioTemplatesController],
})
export class AdminPortfolioTemplatesModule {}
