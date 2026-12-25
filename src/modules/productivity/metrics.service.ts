import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MeasurementType as PrismaMeasurementType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DomainsService } from './domains.service';
import { GoalsService } from './goals.service';
import { computeMetricStats } from './productivity.helpers';
import { ProjectsService } from './projects.service';

@Injectable()
export class MetricsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainsService: DomainsService,
    private readonly projectsService: ProjectsService,
    private readonly goalsService: GoalsService,
  ) {}

  async listMetrics(
    userId: string,
    filters?: { domainId?: string; goalId?: string; projectId?: string },
  ) {
    const rows = await this.prisma.targetMetric.findMany({
      where: {
        userId,
        ...(filters?.domainId ? { domainId: filters.domainId } : {}),
        ...(filters?.goalId ? { goalId: filters.goalId } : {}),
        ...(filters?.projectId ? { projectId: filters.projectId } : {}),
      },
      include: {
        domain: { select: { id: true, name: true, color: true } },
        entries: { orderBy: { recordedAt: 'desc' }, take: 10 },
      },
      orderBy: [{ deadline: 'asc' }, { updatedAt: 'desc' }],
    });

    return rows.map((m) => ({
      ...m,
      ...computeMetricStats(m),
    }));
  }

  async createMetric(userId: string, body: Record<string, any>) {
    if (body.domainId) await this.domainsService.assertOwner(body.domainId, userId);
    if (body.projectId) await this.projectsService.assertOwner(body.projectId, userId);
    if (body.goalId) await this.goalsService.assertOwner(body.goalId, userId);

    const created = await this.prisma.targetMetric.create({
      data: {
        userId,
        domainId: body.domainId ?? null,
        projectId: body.projectId ?? null,
        goalId: body.goalId ?? null,
        name: body.name,
        measurementType: body.measurementType as PrismaMeasurementType,
        unit: body.unit ?? null,
        targetValue: body.targetValue,
        currentValue: body.currentValue ?? 0,
        periodLabel: body.periodLabel ?? 'Weekly',
        startDate: body.startDate ? new Date(body.startDate) : null,
        deadline: body.deadline ? new Date(body.deadline) : null,
        isFinancial: Boolean(body.isFinancial),
      },
      include: {
        domain: { select: { id: true, name: true, color: true } },
        entries: true,
      },
    });

    return {
      ...created,
      ...computeMetricStats(created),
    };
  }

  async updateMetric(id: string, userId: string, body: Record<string, any>) {
    await this.assertOwner(id, userId);
    const updated = await this.prisma.targetMetric.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.measurementType !== undefined
          ? { measurementType: body.measurementType }
          : {}),
        ...(body.unit !== undefined ? { unit: body.unit } : {}),
        ...(body.targetValue !== undefined
          ? { targetValue: body.targetValue }
          : {}),
        ...(body.currentValue !== undefined
          ? { currentValue: body.currentValue }
          : {}),
        ...(body.periodLabel !== undefined
          ? { periodLabel: body.periodLabel }
          : {}),
        ...(body.startDate !== undefined
          ? { startDate: body.startDate ? new Date(body.startDate) : null }
          : {}),
        ...(body.deadline !== undefined
          ? { deadline: body.deadline ? new Date(body.deadline) : null }
          : {}),
        ...(body.isFinancial !== undefined
          ? { isFinancial: body.isFinancial }
          : {}),
      },
      include: {
        domain: { select: { id: true, name: true, color: true } },
        entries: { orderBy: { recordedAt: 'desc' }, take: 10 },
      },
    });

    return {
      ...updated,
      ...computeMetricStats(updated),
    };
  }

  async addEntry(
    metricId: string,
    userId: string,
    body: { value: number; recordedAt?: string | null; note?: string | null; mode: 'ADD' | 'SET' },
  ) {
    const metric = await this.assertOwner(metricId, userId);
    const nextCurrent =
      body.mode === 'SET' ? body.value : metric.currentValue + body.value;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.metricEntry.create({
        data: {
          userId,
          metricId,
          value: body.value,
          recordedAt: body.recordedAt ? new Date(body.recordedAt) : new Date(),
          note: body.note ?? null,
        },
      });

      return tx.targetMetric.update({
        where: { id: metricId },
        data: { currentValue: nextCurrent },
        include: {
          domain: { select: { id: true, name: true, color: true } },
          entries: { orderBy: { recordedAt: 'desc' }, take: 10 },
        },
      });
    });

    return {
      ...updated,
      ...computeMetricStats(updated),
    };
  }

  async deleteMetric(id: string, userId: string) {
    await this.assertOwner(id, userId);
    await this.prisma.targetMetric.delete({ where: { id } });
    return { deleted: true };
  }

  async assertOwner(id: string, userId: string) {
    const found = await this.prisma.targetMetric.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('Target metric not found');
    if (found.userId !== userId) {
      throw new ForbiddenException('Access denied to target metric');
    }
    return found;
  }
}
