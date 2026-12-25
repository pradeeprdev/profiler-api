import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AppScope, AuthenticatedUser, Role } from '../../shared/types';
import {
  addMetricEntrySchema,
  createMetricSchema,
  updateMetricSchema,
} from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { MetricsService } from './metrics.service';

@Controller('productivity/metrics')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('domainId') domainId?: string,
    @Query('goalId') goalId?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.metricsService.listMetrics(user.id, {
      domainId,
      goalId,
      projectId,
    });
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createMetricSchema)) body: any,
  ) {
    return this.metricsService.createMetric(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateMetricSchema)) body: any,
  ) {
    return this.metricsService.updateMetric(id, user.id, body);
  }

  @Post(':id/entries')
  addEntry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(addMetricEntrySchema)) body: any,
  ) {
    return this.metricsService.addEntry(id, user.id, body);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.metricsService.deleteMetric(id, user.id);
  }
}
