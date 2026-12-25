import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MeasurementType as PrismaMeasurementType,
  Prisma,
  RecurrenceFrequency as PrismaRecurrenceFrequency,
  TaskPriority as PrismaPriority,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RecurrenceFrequency } from '../../shared/types';
import { DomainsService } from './domains.service';
import { GoalsService } from './goals.service';
import {
  computeNextRecurrenceDate,
  formatIsoDate,
  parseNaturalLanguageTask,
  startOfDayUtc,
} from './productivity.helpers';
import { ProjectsService } from './projects.service';

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainsService: DomainsService,
    private readonly projectsService: ProjectsService,
    private readonly goalsService: GoalsService,
  ) {}

  async listTasks(
    userId: string,
    filters?: {
      domainId?: string;
      projectId?: string;
      goalId?: string;
      status?: string;
      priority?: string;
      dueFrom?: string;
      dueTo?: string;
      search?: string;
      view?: string;
    },
  ) {
    const todayStart = startOfDayUtc(new Date());
    const todayEnd = new Date(todayStart.getTime() + 86399999);

    const where: Prisma.ProductivityTaskWhereInput = { userId };

    if (filters?.domainId) where.domainId = filters.domainId;
    if (filters?.projectId) where.projectId = filters.projectId;
    if (filters?.goalId) where.goalId = filters.goalId;
    if (filters?.status) where.status = filters.status as PrismaTaskStatus;
    if (filters?.priority) where.priority = filters.priority as PrismaPriority;
    if (filters?.search) {
      where.OR = [
        { title: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    if (filters?.view === 'inbox') {
      where.dueDate = null;
      where.status = {
        notIn: [PrismaTaskStatus.COMPLETED, PrismaTaskStatus.CANCELLED],
      };
    } else if (filters?.view === 'today') {
      where.dueDate = { gte: todayStart, lte: todayEnd };
    } else if (filters?.view === 'overdue') {
      where.dueDate = { lt: todayStart };
      where.status = {
        notIn: [PrismaTaskStatus.COMPLETED, PrismaTaskStatus.CANCELLED],
      };
    } else if (filters?.dueFrom || filters?.dueTo) {
      where.dueDate = {
        ...(filters.dueFrom ? { gte: new Date(filters.dueFrom) } : {}),
        ...(filters.dueTo
          ? { lte: new Date(`${filters.dueTo.slice(0, 10)}T23:59:59.999Z`) }
          : {}),
      };
    }

    const tasks = await this.prisma.productivityTask.findMany({
      where,
      include: this.taskInclude(),
      orderBy: [{ sortOrder: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
    });

    return tasks.map((t) => this.formatTaskResponse(t));
  }

  async parseNaturalInput(userId: string, input: string) {
    const domains = await this.prisma.productivityDomain.findMany({
      where: { userId, status: 'ACTIVE' },
      select: { id: true, name: true, slug: true },
    });
    return parseNaturalLanguageTask(input, domains);
  }

  async createTask(userId: string, body: Record<string, any>) {
    if (body.domainId) await this.domainsService.assertOwner(body.domainId, userId);
    if (body.projectId) await this.projectsService.assertOwner(body.projectId, userId);
    if (body.goalId) await this.goalsService.assertOwner(body.goalId, userId);

    const progress =
      body.status === PrismaTaskStatus.COMPLETED
        ? 100
        : body.targetValue && body.targetValue > 0 && body.achievedValue != null
          ? Math.min(
              100,
              Math.max(
                0,
                Math.round((body.achievedValue / body.targetValue) * 100),
              ),
            )
          : body.progress ?? 0;

    const created = await this.prisma.productivityTask.create({
      data: {
        userId,
        domainId: body.domainId ?? null,
        projectId: body.projectId ?? null,
        goalId: body.goalId ?? null,
        title: body.title,
        description: body.description ?? null,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        startDate: body.startDate ? new Date(body.startDate) : null,
        startTime: body.startTime ?? null,
        endTime: body.endTime ?? null,
        estimatedMinutes: body.estimatedMinutes ?? null,
        actualMinutes: body.actualMinutes ?? null,
        priority: (body.priority as PrismaPriority) ?? PrismaPriority.MEDIUM,
        status: (body.status as PrismaTaskStatus) ?? PrismaTaskStatus.TODO,
        tags: body.tags ?? [],
        notes: body.notes ?? null,
        recurrenceFrequency:
          (body.recurrenceFrequency as PrismaRecurrenceFrequency) ??
          PrismaRecurrenceFrequency.NONE,
        recurrenceInterval: body.recurrenceInterval ?? 1,
        recurrenceWeekdays: body.recurrenceWeekdays ?? [],
        recurrenceUntil: body.recurrenceUntil
          ? new Date(body.recurrenceUntil)
          : null,
        reminderAt: body.reminderAt ? new Date(body.reminderAt) : null,
        progress,
        measurementType:
          (body.measurementType as PrismaMeasurementType) ??
          PrismaMeasurementType.BINARY,
        targetValue: body.targetValue ?? null,
        achievedValue: body.achievedValue ?? null,
        unit: body.unit ?? null,
        completedAt:
          body.status === PrismaTaskStatus.COMPLETED ? new Date() : null,
      },
      include: this.taskInclude(),
    });

    if (created.goalId) {
      await this.goalsService.recomputeHierarchy(created.goalId, userId);
    }

    return this.formatTaskResponse(created);
  }

  async updateTask(id: string, userId: string, body: Record<string, any>) {
    const existing = await this.assertOwner(id, userId);
    if (body.domainId) await this.domainsService.assertOwner(body.domainId, userId);
    if (body.projectId) await this.projectsService.assertOwner(body.projectId, userId);
    if (body.goalId) await this.goalsService.assertOwner(body.goalId, userId);

    const nextTarget =
      body.targetValue !== undefined ? body.targetValue : existing.targetValue;
    const nextAchieved =
      body.achievedValue !== undefined
        ? body.achievedValue
        : existing.achievedValue;

    let nextProgress =
      body.progress !== undefined ? body.progress : existing.progress;
    if (body.status === PrismaTaskStatus.COMPLETED) {
      nextProgress = 100;
    } else if (nextTarget && nextTarget > 0 && nextAchieved != null) {
      nextProgress = Math.min(
        100,
        Math.max(0, Math.round((nextAchieved / nextTarget) * 100)),
      );
    }

    const updated = await this.prisma.productivityTask.update({
      where: { id },
      data: {
        ...(body.domainId !== undefined ? { domainId: body.domainId } : {}),
        ...(body.projectId !== undefined ? { projectId: body.projectId } : {}),
        ...(body.goalId !== undefined ? { goalId: body.goalId } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(body.dueDate !== undefined
          ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
          : {}),
        ...(body.startDate !== undefined
          ? { startDate: body.startDate ? new Date(body.startDate) : null }
          : {}),
        ...(body.startTime !== undefined ? { startTime: body.startTime } : {}),
        ...(body.endTime !== undefined ? { endTime: body.endTime } : {}),
        ...(body.estimatedMinutes !== undefined
          ? { estimatedMinutes: body.estimatedMinutes }
          : {}),
        ...(body.actualMinutes !== undefined
          ? { actualMinutes: body.actualMinutes }
          : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.status !== undefined
          ? {
              status: body.status,
              completedAt:
                body.status === PrismaTaskStatus.COMPLETED
                  ? existing.completedAt || new Date()
                  : null,
            }
          : {}),
        ...(body.tags !== undefined ? { tags: body.tags } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
        ...(body.recurrenceFrequency !== undefined
          ? { recurrenceFrequency: body.recurrenceFrequency }
          : {}),
        ...(body.recurrenceInterval !== undefined
          ? { recurrenceInterval: body.recurrenceInterval }
          : {}),
        ...(body.recurrenceWeekdays !== undefined
          ? { recurrenceWeekdays: body.recurrenceWeekdays }
          : {}),
        ...(body.recurrenceUntil !== undefined
          ? {
              recurrenceUntil: body.recurrenceUntil
                ? new Date(body.recurrenceUntil)
                : null,
            }
          : {}),
        ...(body.reminderAt !== undefined
          ? { reminderAt: body.reminderAt ? new Date(body.reminderAt) : null }
          : {}),
        ...(body.measurementType !== undefined
          ? { measurementType: body.measurementType }
          : {}),
        ...(body.targetValue !== undefined
          ? { targetValue: body.targetValue }
          : {}),
        ...(body.achievedValue !== undefined
          ? { achievedValue: body.achievedValue }
          : {}),
        ...(body.unit !== undefined ? { unit: body.unit } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
        progress: nextProgress,
      },
      include: this.taskInclude(),
    });

    if (updated.goalId) {
      await this.goalsService.recomputeHierarchy(updated.goalId, userId);
    }
    if (existing.goalId && existing.goalId !== updated.goalId) {
      await this.goalsService.recomputeHierarchy(existing.goalId, userId);
    }

    return this.formatTaskResponse(updated);
  }

  /**
   * Completes a task; for recurring tasks, logs completion history and advances dueDate without duplicating task rows.
   */
  async completeTask(
    id: string,
    userId: string,
    body?: { actualMinutes?: number; valueRecorded?: number; notes?: string },
  ) {
    const task = await this.assertOwner(id, userId);
    const todayKey = formatIsoDate(new Date());

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.taskCompletionLog.create({
        data: {
          userId,
          taskId: task.id,
          completedForDate: task.dueDate ? formatIsoDate(task.dueDate) : todayKey,
          actualMinutes: body?.actualMinutes ?? task.actualMinutes ?? null,
          valueRecorded: body?.valueRecorded ?? task.achievedValue ?? null,
          notes: body?.notes ?? null,
        },
      });

      if (task.recurrenceFrequency !== PrismaRecurrenceFrequency.NONE) {
        const baseDate = task.dueDate ? new Date(task.dueDate) : new Date();
        const nextDate = computeNextRecurrenceDate(
          baseDate,
          task.recurrenceFrequency as unknown as RecurrenceFrequency,
          task.recurrenceInterval,
          task.recurrenceWeekdays,
        );
        const withinLimit =
          nextDate && (!task.recurrenceUntil || nextDate <= task.recurrenceUntil);

        if (withinLimit && nextDate) {
          return tx.productivityTask.update({
            where: { id: task.id },
            data: {
              dueDate: nextDate,
              status: PrismaTaskStatus.TODO,
              progress: 0,
              completedAt: null,
              actualMinutes:
                body?.actualMinutes !== undefined
                  ? body.actualMinutes
                  : task.actualMinutes,
            },
            include: this.taskInclude(),
          });
        }
      }

      return tx.productivityTask.update({
        where: { id: task.id },
        data: {
          status: PrismaTaskStatus.COMPLETED,
          progress: 100,
          completedAt: new Date(),
          ...(body?.actualMinutes !== undefined
            ? { actualMinutes: body.actualMinutes }
            : {}),
          ...(body?.valueRecorded !== undefined
            ? { achievedValue: body.valueRecorded }
            : {}),
        },
        include: this.taskInclude(),
      });
    });

    if (result.goalId) {
      await this.goalsService.recomputeHierarchy(result.goalId, userId);
    }

    return this.formatTaskResponse(result);
  }

  async deleteTask(id: string, userId: string) {
    const existing = await this.assertOwner(id, userId);
    await this.prisma.productivityTask.delete({ where: { id } });
    if (existing.goalId) {
      await this.goalsService.recomputeHierarchy(existing.goalId, userId);
    }
    return { deleted: true };
  }

  async carryForwardOverdue(userId: string, targetDateStr?: string) {
    const todayStart = startOfDayUtc(new Date());
    const target = targetDateStr ? new Date(targetDateStr) : todayStart;
    const res = await this.prisma.productivityTask.updateMany({
      where: {
        userId,
        dueDate: { lt: todayStart },
        status: {
          notIn: [PrismaTaskStatus.COMPLETED, PrismaTaskStatus.CANCELLED],
        },
      },
      data: { dueDate: target },
    });
    return { updatedCount: res.count, targetDate: formatIsoDate(target) };
  }

  // Nested Subtasks
  async addSubtask(
    taskId: string,
    userId: string,
    body: { title: string; parentSubtaskId?: string | null },
  ) {
    await this.assertOwner(taskId, userId);
    if (body.parentSubtaskId) {
      const parent = await this.prisma.taskSubtask.findUnique({
        where: { id: body.parentSubtaskId },
      });
      if (!parent || parent.userId !== userId || parent.taskId !== taskId) {
        throw new BadRequestException('Invalid parent subtask');
      }
    }
    const count = await this.prisma.taskSubtask.count({ where: { taskId } });
    const created = await this.prisma.taskSubtask.create({
      data: {
        userId,
        taskId,
        parentSubtaskId: body.parentSubtaskId ?? null,
        title: body.title,
        sortOrder: count,
      },
    });
    await this.syncTaskSubtaskProgress(taskId);
    return created;
  }

  async updateSubtask(
    subtaskId: string,
    userId: string,
    body: { title?: string; isCompleted?: boolean },
  ) {
    const existing = await this.prisma.taskSubtask.findUnique({
      where: { id: subtaskId },
    });
    if (!existing) throw new NotFoundException('Subtask not found');
    if (existing.userId !== userId) {
      throw new ForbiddenException('Access denied to subtask');
    }
    const updated = await this.prisma.taskSubtask.update({
      where: { id: subtaskId },
      data: body,
    });
    await this.syncTaskSubtaskProgress(existing.taskId);
    return updated;
  }

  async deleteSubtask(subtaskId: string, userId: string) {
    const existing = await this.prisma.taskSubtask.findUnique({
      where: { id: subtaskId },
    });
    if (!existing) throw new NotFoundException('Subtask not found');
    if (existing.userId !== userId) {
      throw new ForbiddenException('Access denied to subtask');
    }
    await this.prisma.taskSubtask.delete({ where: { id: subtaskId } });
    await this.syncTaskSubtaskProgress(existing.taskId);
    return { deleted: true };
  }

  // Dependencies (cycle-safe)
  async addDependency(
    taskId: string,
    userId: string,
    dependsOnTaskId: string,
  ) {
    if (taskId === dependsOnTaskId) {
      throw new BadRequestException('A task cannot depend on itself');
    }
    await this.assertOwner(taskId, userId);
    await this.assertOwner(dependsOnTaskId, userId);

    // Check if adding taskId -> dependsOnTaskId creates a cycle
    const visited = new Set<string>();
    const queue = [dependsOnTaskId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur === taskId) {
        throw new BadRequestException('Dependency cycle detected');
      }
      if (visited.has(cur)) continue;
      visited.add(cur);
      const upstream = await this.prisma.taskDependency.findMany({
        where: { taskId: cur },
        select: { dependsOnTaskId: true },
      });
      for (const u of upstream) queue.push(u.dependsOnTaskId);
    }

    return this.prisma.taskDependency.upsert({
      where: {
        taskId_dependsOnTaskId: { taskId, dependsOnTaskId },
      },
      update: {},
      create: { userId, taskId, dependsOnTaskId },
    });
  }

  async removeDependency(dependencyId: string, userId: string) {
    const dep = await this.prisma.taskDependency.findUnique({
      where: { id: dependencyId },
    });
    if (!dep) throw new NotFoundException('Dependency not found');
    if (dep.userId !== userId) {
      throw new ForbiddenException('Access denied to dependency');
    }
    await this.prisma.taskDependency.delete({ where: { id: dependencyId } });
    return { deleted: true };
  }

  private async syncTaskSubtaskProgress(taskId: string) {
    const task = await this.prisma.productivityTask.findUnique({
      where: { id: taskId },
      include: { subtasks: true },
    });
    if (!task || task.subtasks.length === 0) return;
    if (task.targetValue && task.targetValue > 0) return;
    const done = task.subtasks.filter((s) => s.isCompleted).length;
    const pct = Math.round((done / task.subtasks.length) * 100);
    await this.prisma.productivityTask.update({
      where: { id: taskId },
      data: { progress: pct },
    });
  }

  private taskInclude() {
    return {
      domain: { select: { id: true, name: true, color: true, icon: true } },
      project: { select: { id: true, name: true } },
      goal: { select: { id: true, title: true, horizon: true } },
      subtasks: { orderBy: { sortOrder: 'asc' as const } },
      dependencies: {
        include: {
          dependsOn: { select: { id: true, title: true, status: true } },
        },
      },
    };
  }

  private formatTaskResponse(task: any) {
    const flatSubtasks: any[] = task.subtasks || [];
    const byId = new Map<string, any>();
    for (const s of flatSubtasks) {
      byId.set(s.id, { ...s, childSubtasks: [] });
    }
    const roots: any[] = [];
    for (const s of byId.values()) {
      if (s.parentSubtaskId && byId.has(s.parentSubtaskId)) {
        byId.get(s.parentSubtaskId).childSubtasks.push(s);
      } else {
        roots.push(s);
      }
    }

    const isBlockedByDependencies = (task.dependencies || []).some(
      (d: any) => d.dependsOn?.status !== PrismaTaskStatus.COMPLETED,
    );

    return {
      ...task,
      subtasks: roots,
      isBlockedByDependencies,
    };
  }

  async assertOwner(id: string, userId: string) {
    const found = await this.prisma.productivityTask.findUnique({
      where: { id },
    });
    if (!found) throw new NotFoundException('Task not found');
    if (found.userId !== userId) {
      throw new ForbiddenException('Access denied to task');
    }
    return found;
  }
}
