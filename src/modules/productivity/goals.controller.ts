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
  createGoalSchema,
  createMilestoneSchema,
  updateGoalSchema,
  updateMilestoneSchema,
} from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { GoalsService } from './goals.service';

@Controller('productivity/goals')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('domainId') domainId?: string,
    @Query('horizon') horizon?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.goalsService.listGoals(user.id, {
      domainId,
      horizon,
      projectId,
    });
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createGoalSchema)) body: any,
  ) {
    return this.goalsService.createGoal(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateGoalSchema)) body: any,
  ) {
    return this.goalsService.updateGoal(id, user.id, body);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.goalsService.deleteGoal(id, user.id);
  }

  @Post(':id/milestones')
  addMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createMilestoneSchema)) body: any,
  ) {
    return this.goalsService.addMilestone(id, user.id, body);
  }

  @Patch('milestones/:milestoneId')
  updateMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('milestoneId') milestoneId: string,
    @Body(new ZodValidationPipe(updateMilestoneSchema)) body: any,
  ) {
    return this.goalsService.updateMilestone(milestoneId, user.id, body);
  }

  @Delete('milestones/:milestoneId')
  deleteMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('milestoneId') milestoneId: string,
  ) {
    return this.goalsService.deleteMilestone(milestoneId, user.id);
  }
}
