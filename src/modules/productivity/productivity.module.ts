import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { DomainsController } from './domains.controller';
import { DomainsService } from './domains.service';
import { GoalsController } from './goals.controller';
import { GoalsService } from './goals.service';
import { HabitsController } from './habits.controller';
import { HabitsService } from './habits.service';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

@Module({
  controllers: [
    DomainsController,
    ProjectsController,
    GoalsController,
    TasksController,
    MetricsController,
    HabitsController,
    ReviewsController,
    AnalyticsController,
  ],
  providers: [
    DomainsService,
    ProjectsService,
    GoalsService,
    TasksService,
    MetricsService,
    HabitsService,
    ReviewsService,
    AnalyticsService,
  ],
  exports: [
    DomainsService,
    ProjectsService,
    GoalsService,
    TasksService,
    MetricsService,
    HabitsService,
    ReviewsService,
    AnalyticsService,
  ],
})
export class ProductivityModule {}
