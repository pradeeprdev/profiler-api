import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ProductivityDomainStatus as PrismaDomainStatus,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
import { CacheService } from '../../common/cache/cache.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DEFAULT_PRODUCTIVITY_DOMAINS,
  slugifyDomain,
} from './productivity.helpers';

@Injectable()
export class DomainsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async listDomains(userId: string, includeArchived = false) {
    const { value } = await this.cache.getOrSet(
      `prod:domains:${userId}:${includeArchived ? 'all' : 'active'}`,
      60,
      async () => {
        const domains = await this.prisma.productivityDomain.findMany({
          where: {
            userId,
            ...(includeArchived
              ? {}
              : { status: PrismaDomainStatus.ACTIVE }),
          },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            tasks: { select: { id: true, status: true, progress: true } },
            goals: {
              select: {
                id: true,
                status: true,
                autoProgress: true,
                manualProgressOverride: true,
              },
            },
            projects: { select: { id: true, status: true } },
          },
        });

        return domains.map((d) => {
          const activeTasks = d.tasks.filter(
            (t) => t.status !== PrismaTaskStatus.CANCELLED,
          );
          const completedTasks = activeTasks.filter(
            (t) => t.status === PrismaTaskStatus.COMPLETED,
          ).length;
          const goalProgressList = d.goals.map(
            (g) => g.manualProgressOverride ?? g.autoProgress,
          );
          const taskPct =
            activeTasks.length > 0
              ? Math.round((completedTasks / activeTasks.length) * 100)
              : 0;
          const goalPct =
            goalProgressList.length > 0
              ? Math.round(
                  goalProgressList.reduce((a, b) => a + b, 0) /
                    goalProgressList.length,
                )
              : taskPct;

          const progressPct =
            activeTasks.length > 0 && goalProgressList.length > 0
              ? Math.round((taskPct + goalPct) / 2)
              : goalProgressList.length > 0
                ? goalPct
                : taskPct;

          const { tasks: _t, goals: _g, projects: _p, ...base } = d;
          return {
            ...base,
            stats: {
              totalTasks: activeTasks.length,
              completedTasks,
              activeGoals: d.goals.filter((g) => g.status !== 'CANCELLED').length,
              activeProjects: d.projects.filter((p) => p.status !== 'ARCHIVED').length,
              progressPct,
            },
          };
        });
      },
    );
    return value;
  }

  async ensureDefaultDomains(userId: string) {
    const existing = await this.prisma.productivityDomain.findMany({
      where: { userId },
      select: { slug: true },
    });
    const existingSlugs = new Set(existing.map((e) => e.slug));

    const toCreate = DEFAULT_PRODUCTIVITY_DOMAINS.map((d, idx) => ({
      userId,
      name: d.name,
      slug: d.slug,
      icon: d.icon,
      color: d.color,
      description: d.description,
      isDefault: true,
      sortOrder: idx,
    })).filter((d) => !existingSlugs.has(d.slug));

    if (toCreate.length > 0) {
      await this.prisma.productivityDomain.createMany({ data: toCreate });
      await this.cache.delByPrefix(`prod:domains:${userId}`);
    }
    return this.listDomains(userId, false);
  }

  async createDomain(
    userId: string,
    body: {
      name: string;
      icon: string;
      color: string;
      description?: string | null;
      annualObjective?: string | null;
    },
  ) {
    const slug = slugifyDomain(body.name);
    const conflict = await this.prisma.productivityDomain.findUnique({
      where: { userId_slug: { userId, slug } },
    });
    if (conflict) {
      throw new ConflictException(`Domain "${body.name}" already exists`);
    }

    const count = await this.prisma.productivityDomain.count({
      where: { userId },
    });
    const created = await this.prisma.productivityDomain.create({
      data: {
        userId,
        name: body.name,
        slug,
        icon: body.icon,
        color: body.color,
        description: body.description ?? null,
        annualObjective: body.annualObjective ?? null,
        sortOrder: count,
      },
    });
    await this.cache.delByPrefix(`prod:domains:${userId}`);
    return created;
  }

  async updateDomain(
    id: string,
    userId: string,
    body: {
      name?: string;
      icon?: string;
      color?: string;
      description?: string | null;
      annualObjective?: string | null;
      status?: PrismaDomainStatus;
      sortOrder?: number;
    },
  ) {
    const domain = await this.assertOwner(id, userId);
    const nextSlug = body.name ? slugifyDomain(body.name) : undefined;
    if (nextSlug && nextSlug !== domain.slug) {
      const taken = await this.prisma.productivityDomain.findUnique({
        where: { userId_slug: { userId, slug: nextSlug } },
      });
      if (taken && taken.id !== id) {
        throw new ConflictException('A domain with that name already exists');
      }
    }

    const updated = await this.prisma.productivityDomain.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name, slug: nextSlug } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.annualObjective !== undefined
          ? { annualObjective: body.annualObjective }
          : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
      },
    });
    await this.cache.delByPrefix(`prod:domains:${userId}`);
    return updated;
  }

  async deleteDomain(id: string, userId: string) {
    await this.assertOwner(id, userId);
    await this.prisma.productivityDomain.delete({ where: { id } });
    await this.cache.delByPrefix(`prod:domains:${userId}`);
    return { deleted: true };
  }

  async assertOwner(id: string, userId: string) {
    const found = await this.prisma.productivityDomain.findUnique({
      where: { id },
    });
    if (!found) throw new NotFoundException('Domain not found');
    if (found.userId !== userId) {
      throw new ForbiddenException('Access denied to domain');
    }
    return found;
  }
}
