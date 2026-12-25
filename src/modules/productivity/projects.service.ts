import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ProductivityProjectStatus as PrismaProjectStatus,
  TaskPriority as PrismaPriority,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
import { CacheService } from '../../common/cache/cache.service';
import { PrismaService } from '../../prisma/prisma.service';
import { DomainsService } from './domains.service';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainsService: DomainsService,
    private readonly cache: CacheService,
  ) {}

  async listProjects(
    userId: string,
    filters?: { domainId?: string; status?: string },
  ) {
    const cacheKey = `prod:projects:${userId}:${filters?.domainId ?? 'all'}:${filters?.status ?? 'all'}`;
    const { value } = await this.cache.getOrSet(cacheKey, 60, async () => {
      const projects = await this.prisma.productivityProject.findMany({
        where: {
          userId,
          ...(filters?.domainId ? { domainId: filters.domainId } : {}),
          ...(filters?.status
            ? { status: filters.status as PrismaProjectStatus }
            : {}),
        },
        include: {
          domain: { select: { id: true, name: true, color: true, icon: true } },
          tasks: { select: { id: true, status: true, progress: true } },
          goals: {
            select: { id: true, autoProgress: true, manualProgressOverride: true },
          },
          _count: { select: { tasks: true, goals: true, metrics: true } },
        },
        orderBy: [{ deadline: 'asc' }, { updatedAt: 'desc' }],
      });

      return projects.map((p) => {
        const computedProgress = this.computeProgress(p);
        const { tasks: _t, goals: _g, ...rest } = p;
        return { ...rest, computedProgress };
      });
    });
    return value;
  }

  async getProject(id: string, userId: string) {
    const project = await this.prisma.productivityProject.findUnique({
      where: { id },
      include: {
        domain: { select: { id: true, name: true, color: true, icon: true } },
        goals: {
          include: { milestones: true },
          orderBy: { createdAt: 'asc' },
        },
        tasks: {
          include: { subtasks: true },
          orderBy: [{ dueDate: 'asc' }, { priority: 'asc' }],
        },
        metrics: true,
        _count: { select: { tasks: true, goals: true, metrics: true } },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    if (project.userId !== userId) {
      throw new ForbiddenException('Access denied to project');
    }
    return {
      ...project,
      computedProgress: this.computeProgress(project),
    };
  }

  async createProject(
    userId: string,
    body: {
      domainId: string;
      name: string;
      description?: string | null;
      status: PrismaProjectStatus;
      priority: PrismaPriority;
      startDate?: string | null;
      deadline?: string | null;
      notes?: string | null;
      manualProgress?: number | null;
    },
  ) {
    await this.domainsService.assertOwner(body.domainId, userId);
    const created = await this.prisma.productivityProject.create({
      data: {
        userId,
        domainId: body.domainId,
        name: body.name,
        description: body.description ?? null,
        status: body.status,
        priority: body.priority,
        startDate: body.startDate ? new Date(body.startDate) : null,
        deadline: body.deadline ? new Date(body.deadline) : null,
        notes: body.notes ?? null,
        manualProgress: body.manualProgress ?? null,
      },
      include: {
        domain: { select: { id: true, name: true, color: true, icon: true } },
      },
    });
    await this.cache.delByPrefix(`prod:projects:${userId}`);
    return created;
  }

  async updateProject(id: string, userId: string, body: Record<string, any>) {
    await this.assertOwner(id, userId);
    if (body.domainId) {
      await this.domainsService.assertOwner(body.domainId, userId);
    }

    const updated = await this.prisma.productivityProject.update({
      where: { id },
      data: {
        ...(body.domainId !== undefined ? { domainId: body.domainId } : {}),
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.startDate !== undefined
          ? { startDate: body.startDate ? new Date(body.startDate) : null }
          : {}),
        ...(body.deadline !== undefined
          ? { deadline: body.deadline ? new Date(body.deadline) : null }
          : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
        ...(body.manualProgress !== undefined
          ? { manualProgress: body.manualProgress }
          : {}),
      },
      include: {
        domain: { select: { id: true, name: true, color: true, icon: true } },
      },
    });
    await this.cache.delByPrefix(`prod:projects:${userId}`);
    return updated;
  }

  async deleteProject(id: string, userId: string) {
    await this.assertOwner(id, userId);
    await this.prisma.productivityProject.delete({ where: { id } });
    await this.cache.delByPrefix(`prod:projects:${userId}`);
    return { deleted: true };
  }

  async assertOwner(id: string, userId: string) {
    const found = await this.prisma.productivityProject.findUnique({
      where: { id },
    });
    if (!found) throw new NotFoundException('Project not found');
    if (found.userId !== userId) {
      throw new ForbiddenException('Access denied to project');
    }
    return found;
  }

  private computeProgress(project: {
    manualProgress: number | null;
    tasks: Array<{ status: PrismaTaskStatus }>;
    goals: Array<{ autoProgress: number; manualProgressOverride: number | null }>;
  }): number {
    if (typeof project.manualProgress === 'number') {
      return project.manualProgress;
    }
    const activeTasks = project.tasks.filter(
      (t) => t.status !== PrismaTaskStatus.CANCELLED,
    );
    const doneTasks = activeTasks.filter(
      (t) => t.status === PrismaTaskStatus.COMPLETED,
    ).length;

    if (activeTasks.length > 0) {
      return Math.round((doneTasks / activeTasks.length) * 100);
    }
    if (project.goals.length > 0) {
      const sum = project.goals.reduce(
        (acc, g) => acc + (g.manualProgressOverride ?? g.autoProgress),
        0,
      );
      return Math.round(sum / project.goals.length);
    }
    return 0;
  }
}
