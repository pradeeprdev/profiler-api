import { Module } from '@nestjs/common';
import { PortfolioTemplatesController } from './portfolio-templates.controller';
import { PortfoliosController } from './portfolios.controller';
import { PortfoliosService } from './portfolios.service';

@Module({
  controllers: [PortfolioTemplatesController, PortfoliosController],
  providers: [PortfoliosService],
})
export class PortfoliosModule {}
