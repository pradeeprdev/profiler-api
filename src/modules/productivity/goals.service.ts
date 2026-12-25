import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GoalHorizon as PrismaGoalHorizon,
  GoalStatus as PrismaGoalStatus,
  MeasurementType as PrismaMeasurementType,
  TaskPriority as PrismaPriority,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DomainsService } from './domains.service';
import { ProjectsService } from './projects.service';

@Injectable()
export class GoalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainsService: DomainsService,
    private readonly projectsService: ProjectsService,
  ) {}

  async listGoals(
    userId: string,
    filters?: { domainId?: string; horizon?: string; projectId?: string },
  ) {
    const goals = await this.prisma.productivityGoal.findMany({
      where: {
        userId,
        ...(filters?.domainId ? { domainId: filters.domainId } : {}),
        ...(filters?.horizon
          ? { horizon: filters.horizon as PrismaGoalHorizon }
          : {}),
        ...(filters?.projectId ? { projectId: filters.projectId } : {}),
      },
      include: {
        domain: { select: { id: true, name: true, color: true, icon: true } },
        project: { select: { id: true, name: true } },
        milestones: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { tasks: true, childGoals: true, milestones: true } },
      },
      orderBy: [{ horizon: 'asc' }, { deadline: 'asc' }, { createdAt: 'desc' }],
    });

    return goals.map((g) => ({
      ...g,
      effectiveProgress: g.manualProgressOverride ?? g.autoProgress,
    }));
  }

  async createGoal(userId: string, body: Record<string, any>) {
    await this.domainsService.assertOwner(body.domainId, userId);
    if (body.projectId) {
      await this.projectsService.assertOwner(body.projectId, userId);
    }
    if (body.parentGoalId) {
      await this.assertOwner(body.parentGoalId, userId);
    }

    const initialAuto = this.computeScalarProgress(
      body.measurementType,
      body.targetValue ?? null,
      body.currentValue ?? 0,
      body.status,
    );

    const created = await this.prisma.productivityGoal.create({
      data: {
        userId,
        domainId: body.domainId,
        projectId: body.projectId ?? null,
        parentGoalId: body.parentGoalId ?? null,
        horizon: body.horizon as PrismaGoalHorizon,
        title: body.title,
        description: body.description ?? null,
        startDate: body.startDate ? new Date(body.startDate) : null,
        deadline: body.deadline ? new Date(body.deadline) : null,
        priority: body.priority as PrismaPriority,
        status: body.status as PrismaGoalStatus,
        measurementType: body.measurementType as PrismaMeasurementType,
        targetValue: body.targetValue ?? null,
        currentValue: body.currentValue ?? 0,
        unit: body.unit ?? null,
        autoProgress: initialAuto,
        manualProgressOverride: body.manualProgressOverride ?? null,
        notes: body.notes ?? null,
      },
      include: {
        domain: { select: { id: true, name: true, color: true, icon: true } },
        project: { select: { id: true, name: true } },
        milestones: true,
      },
    });

    if (created.parentGoalId) {
      await this.recomputeHierarchy(created.parentGoalId, userId);
    }

    return {
      ...created,
      effectiveProgress: created.manualProgressOverride ?? created.autoProgress,
    };
  }

  async updateGoal(id: string, userId: string, body: Record<string, any>) {
    const existing = await this.assertOwner(id, userId);
    if (body.domainId) {
      await this.domainsService.assertOwner(body.domainId, userId);
    }
    if (body.projectId) {
      await this.projectsService.assertOwner(body.projectId, userId);
    }
    if (body.parentGoalId) {
      if (body.parentGoalId === id) {
        throw new BadRequestException('A goal cannot be its own parent');
      }
      await this.assertOwner(body.parentGoalId, userId);
    }

    await this.prisma.productivityGoal.update({
      where: { id },
      data: {
        ...(body.domainId !== undefined ? { domainId: body.domainId } : {}),
        ...(body.projectId !== undefined ? { projectId: body.projectId } : {}),
        ...(body.parentGoalId !== undefined
          ? { parentGoalId: body.parentGoalId }
          : {}),
        ...(body.horizon !== undefined ? { horizon: body.horizon } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(body.startDate !== undefined
          ? { startDate: body.startDate ? new Date(body.startDate) : null }
          : {}),
        ...(body.deadline !== undefined
          ? { deadline: body.deadline ? new Date(body.deadline) : null }
          : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.measurementType !== undefined
          ? { measurementType: body.measurementType }
          : {}),
        ...(body.targetValue !== undefined
          ? { targetValue: body.targetValue }
          : {}),
        ...(body.currentValue !== undefined
          ? { currentValue: body.currentValue }
          : {}),
        ...(body.unit !== undefined ? { unit: body.unit } : {}),
        ...(body.manualProgressOverride !== undefined
          ? { manualProgressOverride: body.manualProgressOverride }
          : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
    });

    await this.recomputeHierarchy(id, userId);
    if (existing.parentGoalId && existing.parentGoalId !== body.parentGoalId) {
      await this.recomputeHierarchy(existing.parentGoalId, userId);
    }

    const refreshed = await this.prisma.productivityGoal.findUniqueOrThrow({
      where: { id },
      include: {
        domain: { select: { id: true, name: true, color: true, icon: true } },
        project: { select: { id: true, name: true } },
        milestones: { orderBy: { sortOrder: 'asc' } },
      },
    });

    return {
      ...refreshed,
      effectiveProgress:
        refreshed.manualProgressOverride ?? refreshed.autoProgress,
    };
  }

  async deleteGoal(id: string, userId: string) {
    const existing = await this.assertOwner(id, userId);
    await this.prisma.productivityGoal.delete({ where: { id } });
    if (existing.parentGoalId) {
      await this.recomputeHierarchy(existing.parentGoalId, userId);
    }
    return { deleted: true };
  }

  async addMilestone(
    goalId: string,
    userId: string,
    body: { title: string; dueDate?: string | null },
  ) {
    await this.assertOwner(goalId, userId);
    const count = await this.prisma.goalMilestone.count({ where: { goalId } });
    const created = await this.prisma.goalMilestone.create({
      data: {
        userId,
        goalId,
        title: body.title,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        sortOrder: count,
      },
    });
    await this.recomputeHierarchy(goalId, userId);
    return created;
  }

  async updateMilestone(
    milestoneId: string,
    userId: string,
    body: { title?: string; dueDate?: string | null; isCompleted?: boolean },
  ) {
    const m = await this.prisma.goalMilestone.findUnique({
      where: { id: milestoneId },
    });
    if (!m) throw new NotFoundException('Milestone not found');
    if (m.userId !== userId) {
      throw new ForbiddenException('Access denied to milestone');
    }

    const updated = await this.prisma.goalMilestone.update({
      where: { id: milestoneId },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.dueDate !== undefined
          ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
          : {}),
        ...(body.isCompleted !== undefined
          ? {
              isCompleted: body.isCompleted,
              completedAt: body.isCompleted ? new Date() : null,
            }
          : {}),
      },
    });
    await this.recomputeHierarchy(m.goalId, userId);
    return updated;
  }

  async deleteMilestone(milestoneId: string, userId: string) {
    const m = await this.prisma.goalMilestone.findUnique({
      where: { id: milestoneId },
    });
    if (!m) throw new NotFoundException('Milestone not found');
    if (m.userId !== userId) {
      throw new ForbiddenException('Access denied to milestone');
    }
    await this.prisma.goalMilestone.delete({ where: { id: milestoneId } });
    await this.recomputeHierarchy(m.goalId, userId);
    return { deleted: true };
  }

  private loadGoalForRollup(id: string) {
    return this.prisma.productivityGoal.findUnique({
      where: { id },
      include: {
        childGoals: {
          select: {
            id: true,
            status: true,
            autoProgress: true,
            manualProgressOverride: true,
          },
        },
        milestones: { select: { id: true, isCompleted: true } },
        tasks: { select: { id: true, status: true, progress: true } },
      },
    });
  }

  /**
   * Recomputes autoProgress for a goal and rolls up to all ancestor goals.
   */
  async recomputeHierarchy(startGoalId: string, userId: string): Promise<void> {
    const visited = new Set<string>();
    let currentId: string | null = startGoalId;

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const goal = await this.loadGoalForRollup(currentId);
      if (!goal || goal.userId !== userId) break;

      const activeChildren = goal.childGoals.filter(
        (c) => c.status !== PrismaGoalStatus.CANCELLED,
      );
      const activeTasks = goal.tasks.filter(
        (t) => t.status !== PrismaTaskStatus.CANCELLED,
      );

      let nextAuto = this.computeScalarProgress(
        goal.measurementType,
        goal.targetValue,
        goal.currentValue,
        goal.status,
      );

      if (goal.targetValue && goal.targetValue > 0) {
        nextAuto = this.computeScalarProgress(
          goal.measurementType,
          goal.targetValue,
          goal.currentValue,
          goal.status,
        );
      } else if (activeChildren.length > 0) {
        const sum = activeChildren.reduce(
          (acc, c) => acc + (c.manualProgressOverride ?? c.autoProgress),
          0,
        );
        nextAuto = Math.round(sum / activeChildren.length);
      } else if (goal.milestones.length > 0) {
        const done = goal.milestones.filter((m) => m.isCompleted).length;
        nextAuto = Math.round((done / goal.milestones.length) * 100);
      } else if (activeTasks.length > 0) {
        const done = activeTasks.filter(
          (t) => t.status === PrismaTaskStatus.COMPLETED,
        ).length;
        nextAuto = Math.round((done / activeTasks.length) * 100);
      }

      await this.prisma.productivityGoal.update({
        where: { id: goal.id },
        data: { autoProgress: Math.min(100, Math.max(0, nextAuto)) },
      });

      currentId = goal.parentGoalId;
    }
  }

  private computeScalarProgress(
    measurementType: PrismaMeasurementType,
    targetValue: number | null,
    currentValue: number,
    status: PrismaGoalStatus,
  ): number {
    if (status === PrismaGoalStatus.COMPLETED) return 100;
    if (
      measurementType !== PrismaMeasurementType.BINARY &&
      targetValue &&
      targetValue > 0
    ) {
      return Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100)));
    }
    return status === PrismaGoalStatus.IN_PROGRESS ? 25 : 0;
  }

  async assertOwner(id: string, userId: string) {
    const found = await this.prisma.productivityGoal.findUnique({
      where: { id },
    });
    if (!found) throw new NotFoundException('Goal not found');
    if (found.userId !== userId) {
      throw new ForbiddenException('Access denied to goal');
    }
    return found;
  }
}
