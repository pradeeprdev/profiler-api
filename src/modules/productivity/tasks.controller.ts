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
  addTaskDependencySchema,
  createSubtaskSchema,
  createTaskSchema,
  parseNaturalTaskSchema,
  updateSubtaskSchema,
  updateTaskSchema,
} from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { TasksService } from './tasks.service';

@Controller('productivity/tasks')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('domainId') domainId?: string,
    @Query('projectId') projectId?: string,
    @Query('goalId') goalId?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('dueFrom') dueFrom?: string,
    @Query('dueTo') dueTo?: string,
    @Query('search') search?: string,
    @Query('view') view?: string,
  ) {
    return this.tasksService.listTasks(user.id, {
      domainId,
      projectId,
      goalId,
      status,
      priority,
      dueFrom,
      dueTo,
      search,
      view,
    });
  }

  @Post('parse-natural')
  parseNatural(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(parseNaturalTaskSchema))
    body: { input: string },
  ) {
    return this.tasksService.parseNaturalInput(user.id, body.input);
  }

  @Post('carry-forward')
  carryForward(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { targetDate?: string },
  ) {
    return this.tasksService.carryForwardOverdue(user.id, body?.targetDate);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTaskSchema)) body: any,
  ) {
    return this.tasksService.createTask(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateTaskSchema)) body: any,
  ) {
    return this.tasksService.updateTask(id, user.id, body);
  }

  @Post(':id/complete')
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { actualMinutes?: number; valueRecorded?: number; notes?: string },
  ) {
    return this.tasksService.completeTask(id, user.id, body);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.tasksService.deleteTask(id, user.id);
  }

  @Post(':id/subtasks')
  addSubtask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createSubtaskSchema)) body: any,
  ) {
    return this.tasksService.addSubtask(id, user.id, body);
  }

  @Patch('subtasks/:subtaskId')
  updateSubtask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('subtaskId') subtaskId: string,
    @Body(new ZodValidationPipe(updateSubtaskSchema)) body: any,
  ) {
    return this.tasksService.updateSubtask(subtaskId, user.id, body);
  }

  @Delete('subtasks/:subtaskId')
  deleteSubtask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('subtaskId') subtaskId: string,
  ) {
    return this.tasksService.deleteSubtask(subtaskId, user.id);
  }

  @Post(':id/dependencies')
  addDependency(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(addTaskDependencySchema))
    body: { dependsOnTaskId: string },
  ) {
    return this.tasksService.addDependency(id, user.id, body.dependsOnTaskId);
  }

  @Delete('dependencies/:dependencyId')
  removeDependency(
    @CurrentUser() user: AuthenticatedUser,
    @Param('dependencyId') dependencyId: string,
  ) {
    return this.tasksService.removeDependency(dependencyId, user.id);
  }
}
