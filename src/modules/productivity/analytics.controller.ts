import { Controller, Get, Post, Query } from '@nestjs/common';
import { AppScope, AuthenticatedUser, Role } from '../../shared/types';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AnalyticsService } from './analytics.service';

@Controller('productivity/analytics')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('command-center')
  getCommandCenter(@CurrentUser() user: AuthenticatedUser) {
    return this.analyticsService.getCommandCenter(user.id);
  }

  @Get('overview')
  getOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('domainId') domainId?: string,
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
  ) {
    return this.analyticsService.getAnalyticsOverview(user.id, {
      from,
      to,
      domainId,
      projectId,
      status,
      priority,
    });
  }

  @Post('reminders/sync')
  syncReminders(@CurrentUser() user: AuthenticatedUser) {
    return this.analyticsService.syncReminders(user.id);
  }
}
