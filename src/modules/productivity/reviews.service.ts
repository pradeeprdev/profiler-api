import { Injectable } from '@nestjs/common';
import {
  ReviewPeriodType as PrismaReviewPeriodType,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  MeasurementType,
  ProductivityReviewDto,
  ReviewPeriodType,
} from '../../shared/types';
import {
  computeMetricStats,
  formatIsoDate,
  getIsoWeekKey,
  getPeriodBounds,
} from './productivity.helpers';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  resolvePeriod(periodTypeParam?: string, periodKeyParam?: string): {
    periodType: ReviewPeriodType;
    periodKey: string;
  } {
    const validTypes = Object.values(ReviewPeriodType) as string[];
    const periodType = validTypes.includes(periodTypeParam ?? '')
      ? (periodTypeParam as ReviewPeriodType)
      : ReviewPeriodType.WEEKLY;

    const now = new Date();
    let periodKey = periodKeyParam?.trim();
    if (!periodKey) {
      if (periodType === ReviewPeriodType.DAILY) {
        periodKey = formatIsoDate(now);
      } else if (periodType === ReviewPeriodType.MONTHLY) {
        periodKey = formatIsoDate(now).slice(0, 7);
      } else if (periodType === ReviewPeriodType.YEARLY) {
        periodKey = String(now.getUTCFullYear());
      } else {
        periodKey = getIsoWeekKey(now);
      }
    }

    return { periodType, periodKey };
  }

  private async computePeriodSummary(
    userId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<ProductivityReviewDto['computed']> {
    const startIso = formatIsoDate(startDate);
    const endIso = formatIsoDate(endDate);

    const [domains, periodTasks, completionLogs, metrics] = await Promise.all([
      this.prisma.productivityDomain.findMany({
        where: { userId },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.productivityTask.findMany({
        where: {
          userId,
          OR: [
            { dueDate: { gte: startDate, lte: endDate } },
            { completedAt: { gte: startDate, lte: endDate } },
          ],
        },
        include: {
          domain: { select: { id: true, name: true, color: true } },
        },
      }),
      this.prisma.taskCompletionLog.findMany({
        where: {
          userId,
          completedForDate: { gte: startIso, lte: endIso },
        },
        include: {
          task: {
            select: {
              id: true,
              title: true,
              domainId: true,
              domain: { select: { id: true, name: true, color: true } },
            },
          },
        },
      }),
      this.prisma.targetMetric.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    const loggedTaskIds = new Set(completionLogs.map((l) => l.taskId));

    const cancelledTasks = periodTasks.filter(
      (t) => t.status === PrismaTaskStatus.CANCELLED,
    ).length;

    const completedPeriodTaskIds = new Set(
      periodTasks
        .filter((t) => t.status === PrismaTaskStatus.COMPLETED)
        .map((t) => t.id),
    );
    for (const id of loggedTaskIds) {
      completedPeriodTaskIds.add(id);
    }

    const totalTaskIds = new Set(periodTasks.map((t) => t.id));
    for (const id of loggedTaskIds) {
      totalTaskIds.add(id);
    }

    const plannedTasks = Math.max(0, totalTaskIds.size - cancelledTasks);
    const completedTasks = completedPeriodTaskIds.size;
    const incompleteTasks = Math.max(0, plannedTasks - completedTasks);
    const completionPct =
      plannedTasks > 0 ? Math.round((completedTasks / plannedTasks) * 100) : 0;

    // Day-by-day productivity count
    const dayCounts = new Map<string, number>();
    for (const t of periodTasks) {
      if (t.completedAt && t.completedAt >= startDate && t.completedAt <= endDate) {
        const key = formatIsoDate(t.completedAt);
        dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
      }
    }
    for (const log of completionLogs) {
      dayCounts.set(
        log.completedForDate,
        (dayCounts.get(log.completedForDate) ?? 0) + 1,
      );
    }

    let mostProductiveDay: string | null = null;
    let bestCount = 0;
    for (const [day, count] of dayCounts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        mostProductiveDay = day;
      }
    }

    const domainAgg = new Map<
      string,
      { domainId: string; domainName: string; color: string; total: number; completed: number }
    >();
    for (const d of domains) {
      domainAgg.set(d.id, {
        domainId: d.id,
        domainName: d.name,
        color: d.color,
        total: 0,
        completed: 0,
      });
    }

    const seenPerDomain = new Set<string>();
    for (const t of periodTasks) {
      if (t.status === PrismaTaskStatus.CANCELLED || !t.domainId || !t.domain) continue;
      if (!domainAgg.has(t.domainId)) {
        domainAgg.set(t.domainId, {
          domainId: t.domainId,
          domainName: t.domain.name,
          color: t.domain.color,
          total: 0,
          completed: 0,
        });
      }
      const bucket = domainAgg.get(t.domainId)!;
      bucket.total += 1;
      if (t.status === PrismaTaskStatus.COMPLETED || loggedTaskIds.has(t.id)) {
        bucket.completed += 1;
      }
      seenPerDomain.add(t.id);
    }

    for (const log of completionLogs) {
      if (seenPerDomain.has(log.taskId)) continue;
      const dId = log.task.domainId;
      if (!dId || !log.task.domain) continue;
      if (!domainAgg.has(dId)) {
        domainAgg.set(dId, {
          domainId: dId,
          domainName: log.task.domain.name,
          color: log.task.domain.color,
          total: 0,
          completed: 0,
        });
      }
      const bucket = domainAgg.get(dId)!;
      bucket.total += 1;
      bucket.completed += 1;
      seenPerDomain.add(log.taskId);
    }

    const domainPerformance = Array.from(domainAgg.values())
      .filter((d) => d.total > 0)
      .map((d) => ({
        domainId: d.domainId,
        domainName: d.domainName,
        color: d.color,
        totalTasks: d.total,
        completedTasks: d.completed,
        completionPct: d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0,
      }));

    const metricAchievements = metrics.map((m) => {
      const stats = computeMetricStats(m);
      return {
        metricId: m.id,
        name: m.name,
        targetValue: m.targetValue,
        currentValue: m.currentValue,
        unit: m.unit,
        measurementType: m.measurementType as unknown as MeasurementType,
        achievementPct: stats.achievementPct,
      };
    });

    const missedTasks = periodTasks
      .filter(
        (t) =>
          t.status !== PrismaTaskStatus.COMPLETED &&
          t.status !== PrismaTaskStatus.CANCELLED &&
          t.dueDate !== null &&
          t.dueDate <= endDate,
      )
      .slice(0, 20)
      .map((t) => ({
        id: t.id,
        title: t.title,
        dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      }));

    return {
      plannedTasks,
      completedTasks,
      incompleteTasks,
      cancelledTasks,
      completionPct,
      mostProductiveDay,
      domainPerformance,
      metricAchievements,
      missedTasks,
    };
  }

  async getReview(
    userId: string,
    periodTypeParam?: string,
    periodKeyParam?: string,
  ): Promise<ProductivityReviewDto> {
    const { periodType, periodKey } = this.resolvePeriod(
      periodTypeParam,
      periodKeyParam,
    );
    const { startDate, endDate } = getPeriodBounds(periodType, periodKey);

    const [saved, computed] = await Promise.all([
      this.prisma.productivityReview.findUnique({
        where: {
          userId_periodType_periodKey: {
            userId,
            periodType: periodType as unknown as PrismaReviewPeriodType,
            periodKey,
          },
        },
      }),
      this.computePeriodSummary(userId, startDate, endDate),
    ]);

    return {
      id: saved?.id,
      periodType,
      periodKey,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      wentWell: saved?.wentWell ?? '',
      wentWrong: saved?.wentWrong ?? '',
      lessonsLearned: saved?.lessonsLearned ?? '',
      improvementsNext: saved?.improvementsNext ?? '',
      biggestAchievement: saved?.biggestAchievement ?? '',
      notes: saved?.notes ?? '',
      computed,
    };
  }

  async upsertReview(
    userId: string,
    body: Record<string, any>,
  ): Promise<ProductivityReviewDto> {
    const { periodType, periodKey } = this.resolvePeriod(
      body.periodType,
      body.periodKey,
    );
    const { startDate, endDate } = getPeriodBounds(periodType, periodKey);
    const computed = await this.computePeriodSummary(userId, startDate, endDate);

    const saved = await this.prisma.productivityReview.upsert({
      where: {
        userId_periodType_periodKey: {
          userId,
          periodType: periodType as unknown as PrismaReviewPeriodType,
          periodKey,
        },
      },
      create: {
        userId,
        periodType: periodType as unknown as PrismaReviewPeriodType,
        periodKey,
        startDate,
        endDate,
        summaryJson: computed as any,
        wentWell: body.wentWell ?? null,
        wentWrong: body.wentWrong ?? null,
        lessonsLearned: body.lessonsLearned ?? null,
        improvementsNext: body.improvementsNext ?? null,
        biggestAchievement: body.biggestAchievement ?? null,
        notes: body.notes ?? null,
      },
      update: {
        startDate,
        endDate,
        summaryJson: computed as any,
        ...(body.wentWell !== undefined ? { wentWell: body.wentWell } : {}),
        ...(body.wentWrong !== undefined ? { wentWrong: body.wentWrong } : {}),
        ...(body.lessonsLearned !== undefined
          ? { lessonsLearned: body.lessonsLearned }
          : {}),
        ...(body.improvementsNext !== undefined
          ? { improvementsNext: body.improvementsNext }
          : {}),
        ...(body.biggestAchievement !== undefined
          ? { biggestAchievement: body.biggestAchievement }
          : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
    });

    return {
      id: saved.id,
      periodType,
      periodKey,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      wentWell: saved.wentWell ?? '',
      wentWrong: saved.wentWrong ?? '',
      lessonsLearned: saved.lessonsLearned ?? '',
      improvementsNext: saved.improvementsNext ?? '',
      biggestAchievement: saved.biggestAchievement ?? '',
      notes: saved.notes ?? '',
      computed,
    };
  }
}
