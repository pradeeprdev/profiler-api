import { Injectable } from '@nestjs/common';
import {
  GoalHorizon as PrismaGoalHorizon,
  GoalStatus as PrismaGoalStatus,
  NotificationType,
  Prisma,
  ProductivityDomainStatus as PrismaDomainStatus,
  ProductivityProjectStatus as PrismaProjectStatus,
  TaskPriority as PrismaPriority,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CommandCenterOverviewDto,
  GoalHorizon,
  GoalStatus,
  ProductivityAnalyticsDto,
  ProductivityProjectStatus,
  ReviewPeriodType,
} from '../../shared/types';
import {
  computeMetricStats,
  formatIsoDate,
  getIsoWeekKey,
  getPeriodBounds,
  startOfDayUtc,
} from './productivity.helpers';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getCommandCenter(userId: string): Promise<CommandCenterOverviewDto> {
    const todayStart = startOfDayUtc(new Date());
    const todayEnd = new Date(todayStart.getTime() + 86399999);
    const todayIso = formatIsoDate(todayStart);

    const weekKey = getIsoWeekKey(todayStart);
    const monthKey = todayIso.slice(0, 7);
    const weekBounds = getPeriodBounds(ReviewPeriodType.WEEKLY, weekKey);
    const monthBounds = getPeriodBounds(ReviewPeriodType.MONTHLY, monthKey);

    const [domains, allTasks, activeGoals, metrics, todayLogs] =
      await Promise.all([
        this.prisma.productivityDomain.findMany({
          where: { userId, status: PrismaDomainStatus.ACTIVE },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        }),
        this.prisma.productivityTask.findMany({
          where: { userId },
          include: {
            domain: { select: { id: true, name: true, color: true, icon: true } },
            project: { select: { id: true, name: true } },
            goal: { select: { id: true, title: true, horizon: true } },
            subtasks: { orderBy: { sortOrder: 'asc' } },
            dependencies: {
              include: {
                dependsOn: { select: { id: true, title: true, status: true } },
              },
            },
          },
          orderBy: [{ dueDate: 'asc' }, { priority: 'asc' }, { createdAt: 'desc' }],
        }),
        this.prisma.productivityGoal.findMany({
          where: {
            userId,
            status: {
              in: [
                PrismaGoalStatus.IN_PROGRESS,
                PrismaGoalStatus.NOT_STARTED,
                PrismaGoalStatus.AT_RISK,
              ],
            },
          },
          include: {
            domain: { select: { id: true, name: true, color: true, icon: true } },
            project: { select: { id: true, name: true } },
            milestones: { orderBy: { sortOrder: 'asc' } },
            _count: { select: { tasks: true, childGoals: true, milestones: true } },
          },
          orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
          take: 8,
        }),
        this.prisma.targetMetric.findMany({
          where: { userId },
          include: {
            domain: { select: { id: true, name: true, color: true } },
            entries: { orderBy: { recordedAt: 'desc' }, take: 5 },
          },
          orderBy: [{ deadline: 'asc' }, { updatedAt: 'desc' }],
          take: 8,
        }),
        this.prisma.taskCompletionLog.findMany({
          where: { userId, completedForDate: todayIso },
        }),
      ]);

    const todayLogTaskIds = new Set(todayLogs.map((l) => l.taskId));

    const isCompleted = (s: PrismaTaskStatus) => s === PrismaTaskStatus.COMPLETED;
    const isCancelled = (s: PrismaTaskStatus) => s === PrismaTaskStatus.CANCELLED;
    const isOpen = (s: PrismaTaskStatus) => !isCompleted(s) && !isCancelled(s);

    const todayTasks = allTasks.filter((t) => {
      if (isCancelled(t.status)) return false;
      const dueToday =
        t.dueDate !== null && t.dueDate >= todayStart && t.dueDate <= todayEnd;
      const completedToday =
        (t.completedAt !== null &&
          t.completedAt >= todayStart &&
          t.completedAt <= todayEnd) ||
        todayLogTaskIds.has(t.id);
      return dueToday || completedToday;
    });

    const todayTotalTasks = todayTasks.length;
    const todayCompletedTasks = todayTasks.filter(
      (t) => isCompleted(t.status) || todayLogTaskIds.has(t.id),
    ).length;
    const todayCompletionPct =
      todayTotalTasks > 0
        ? Math.round((todayCompletedTasks / todayTotalTasks) * 100)
        : 0;

    const pendingTasksList = allTasks.filter((t) => isOpen(t.status));
    const overdueTasksList = pendingTasksList.filter(
      (t) => t.dueDate !== null && t.dueDate < todayStart,
    );

    const upcomingDeadlines = pendingTasksList
      .filter((t) => t.dueDate !== null && t.dueDate >= todayStart)
      .slice(0, 8)
      .map((t) => this.serializeTask(t));

    const calcRangeCompletion = (start: Date, end: Date) => {
      const relevant = allTasks.filter((t) => {
        if (isCancelled(t.status)) return false;
        const inDue =
          t.dueDate !== null && t.dueDate >= start && t.dueDate <= end;
        const inCompleted =
          t.completedAt !== null &&
          t.completedAt >= start &&
          t.completedAt <= end;
        return inDue || inCompleted;
      });
      if (relevant.length === 0) return 0;
      const done = relevant.filter((t) => isCompleted(t.status)).length;
      return Math.round((done / relevant.length) * 100);
    };

    const weeklyProgressPct = calcRangeCompletion(
      weekBounds.startDate,
      weekBounds.endDate,
    );
    const monthlyProgressPct = calcRangeCompletion(
      monthBounds.startDate,
      monthBounds.endDate,
    );

    const domainPerformance = domains.map((d) => {
      const tasksInDomain = allTasks.filter(
        (t) => t.domainId === d.id && !isCancelled(t.status),
      );
      const completedInDomain = tasksInDomain.filter((t) =>
        isCompleted(t.status),
      ).length;
      return {
        id: d.id,
        name: d.name,
        color: d.color,
        icon: d.icon,
        totalTasks: tasksInDomain.length,
        completedTasks: completedInDomain,
        progressPct:
          tasksInDomain.length > 0
            ? Math.round((completedInDomain / tasksInDomain.length) * 100)
            : 0,
      };
    });

    const enrichedMetrics = metrics.map((m) => ({
      ...m,
      startDate: m.startDate ? m.startDate.toISOString() : null,
      deadline: m.deadline ? m.deadline.toISOString() : null,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
      entries: m.entries.map((e) => ({
        id: e.id,
        value: e.value,
        recordedAt: e.recordedAt.toISOString(),
        note: e.note,
      })),
      ...computeMetricStats(m),
    }));

    const smartSuggestions: CommandCenterOverviewDto['smartSuggestions'] = [];
    for (const t of overdueTasksList.slice(0, 2)) {
      smartSuggestions.push({
        kind: 'OVERDUE',
        title: `Overdue: ${t.title}`,
        subtitle: t.dueDate
          ? `Was due ${formatIsoDate(t.dueDate)}. Reschedule or carry forward to today.`
          : 'Overdue task requires attention.',
        taskId: t.id,
      });
    }

    const criticalDueSoon = pendingTasksList.find(
      (t) =>
        (t.priority === PrismaPriority.CRITICAL ||
          t.priority === PrismaPriority.HIGH) &&
        t.dueDate !== null &&
        t.dueDate >= todayStart &&
        t.dueDate <= new Date(todayStart.getTime() + 2 * 86400000),
    );
    if (criticalDueSoon) {
      smartSuggestions.push({
        kind: 'CRITICAL',
        title: `High-priority focus: ${criticalDueSoon.title}`,
        subtitle: `Due ${formatIsoDate(criticalDueSoon.dueDate!)} (${criticalDueSoon.priority}).`,
        taskId: criticalDueSoon.id,
      });
    }

    for (const m of enrichedMetrics) {
      if (
        m.dailyAverageRequired !== null &&
        m.dailyAverageRequired > 0 &&
        m.remainingValue > 0
      ) {
        smartSuggestions.push({
          kind: 'PACE_ALERT',
          title: `${m.name}: ${m.dailyAverageRequired}${m.unit ? ` ${m.unit}` : ''}/day required`,
          subtitle: `${m.currentValue}/${m.targetValue} achieved (${m.achievementPct}%).`,
          metricId: m.id,
        });
        break;
      }
    }

    if (smartSuggestions.length < 4) {
      smartSuggestions.push({
        kind: 'REVIEW',
        title: `Review ${weekKey} execution & targets`,
        subtitle:
          'Inspect planned vs completed tasks and write this week’s reflection.',
      });
    }

    return {
      todayDate: todayIso,
      todayCompletionPct,
      todayTotalTasks,
      todayCompletedTasks,
      pendingTasks: pendingTasksList.length,
      overdueTasks: overdueTasksList.length,
      upcomingDeadlines,
      activeGoals: activeGoals.map((g) => ({
        ...g,
        startDate: g.startDate ? g.startDate.toISOString() : null,
        deadline: g.deadline ? g.deadline.toISOString() : null,
        createdAt: g.createdAt.toISOString(),
        updatedAt: g.updatedAt.toISOString(),
        effectiveProgress: g.manualProgressOverride ?? g.autoProgress,
        milestones: g.milestones.map((ms) => ({
          id: ms.id,
          goalId: ms.goalId,
          title: ms.title,
          dueDate: ms.dueDate ? ms.dueDate.toISOString() : null,
          isCompleted: ms.isCompleted,
          completedAt: ms.completedAt ? ms.completedAt.toISOString() : null,
          sortOrder: ms.sortOrder,
        })),
      })) as any,
      weeklyProgressPct,
      monthlyProgressPct,
      domainPerformance,
      smartSuggestions,
      metricsHighlights: enrichedMetrics.slice(0, 6) as any,
    };
  }

  async getAnalyticsOverview(
    userId: string,
    filters?: {
      from?: string;
      to?: string;
      domainId?: string;
      projectId?: string;
      status?: string;
      priority?: string;
    },
  ): Promise<ProductivityAnalyticsDto> {
    const today = startOfDayUtc(new Date());
    const toDate = filters?.to
      ? startOfDayUtc(new Date(filters.to))
      : today;
    const fromDate = filters?.from
      ? startOfDayUtc(new Date(filters.from))
      : new Date(toDate.getTime() - 13 * 86400000);
    const toEnd = new Date(toDate.getTime() + 86399999);

    const taskWhere: Prisma.ProductivityTaskWhereInput = { userId };
    if (filters?.domainId) taskWhere.domainId = filters.domainId;
    if (filters?.projectId) taskWhere.projectId = filters.projectId;
    if (filters?.status) taskWhere.status = filters.status as PrismaTaskStatus;
    if (filters?.priority) taskWhere.priority = filters.priority as PrismaPriority;

    const goalWhere: Prisma.ProductivityGoalWhereInput = { userId };
    if (filters?.domainId) goalWhere.domainId = filters.domainId;
    if (filters?.projectId) goalWhere.projectId = filters.projectId;

    const projectWhere: Prisma.ProductivityProjectWhereInput = { userId };
    if (filters?.domainId) projectWhere.domainId = filters.domainId;

    const [domains, tasks, completionLogs, goals, projects] = await Promise.all(
      [
        this.prisma.productivityDomain.findMany({
          where: { userId },
          orderBy: { sortOrder: 'asc' },
        }),
        this.prisma.productivityTask.findMany({
          where: taskWhere,
          include: {
            domain: { select: { id: true, name: true, color: true } },
          },
        }),
        this.prisma.taskCompletionLog.findMany({
          where: {
            userId,
            completedForDate: {
              gte: formatIsoDate(new Date(today.getTime() - 180 * 86400000)),
              lte: formatIsoDate(toEnd),
            },
          },
        }),
        this.prisma.productivityGoal.findMany({
          where: goalWhere,
          include: {
            domain: { select: { id: true, name: true } },
          },
        }),
        this.prisma.productivityProject.findMany({
          where: projectWhere,
          include: {
            domain: { select: { id: true, name: true } },
            tasks: { select: { status: true } },
          },
        }),
      ],
    );

    const taskIdsSet = new Set(tasks.map((t) => t.id));
    const filteredLogs = completionLogs.filter((l) => taskIdsSet.has(l.taskId));

    // 1. Daily completion trend across [fromDate..toDate] (capped at 45 days for readable charts)
    const totalDays = Math.min(
      45,
      Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / 86400000) + 1),
    );
    const chartStart = new Date(toDate.getTime() - (totalDays - 1) * 86400000);
    const dailyCompletionTrend: ProductivityAnalyticsDto['dailyCompletionTrend'] = [];
    const overdueTrend: ProductivityAnalyticsDto['overdueTrend'] = [];

    for (let i = 0; i < totalDays; i++) {
      const dayStart = new Date(chartStart.getTime() + i * 86400000);
      const dayEnd = new Date(dayStart.getTime() + 86399999);
      const dayIso = formatIsoDate(dayStart);

      const planned = tasks.filter(
        (t) =>
          t.status !== PrismaTaskStatus.CANCELLED &&
          t.dueDate !== null &&
          t.dueDate >= dayStart &&
          t.dueDate <= dayEnd,
      ).length;

      const completedFromTasks = tasks.filter(
        (t) =>
          t.completedAt !== null &&
          t.completedAt >= dayStart &&
          t.completedAt <= dayEnd,
      ).length;
      const completedFromLogs = filteredLogs.filter(
        (l) => l.completedForDate === dayIso,
      ).length;

      const overdueCount = tasks.filter(
        (t) =>
          t.status !== PrismaTaskStatus.CANCELLED &&
          t.dueDate !== null &&
          t.dueDate < dayStart &&
          (t.completedAt === null || t.completedAt > dayEnd),
      ).length;

      dailyCompletionTrend.push({
        date: dayIso,
        planned,
        completed: completedFromTasks + completedFromLogs,
      });
      overdueTrend.push({ date: dayIso, overdueCount });
    }

    // 2. Weekly productivity trend (last 8 weeks)
    const weeklyProductivityTrend: ProductivityAnalyticsDto['weeklyProductivityTrend'] = [];
    for (let w = 7; w >= 0; w--) {
      const ref = new Date(toDate.getTime() - w * 7 * 86400000);
      const weekKey = getIsoWeekKey(ref);
      const { startDate, endDate } = getPeriodBounds(
        ReviewPeriodType.WEEKLY,
        weekKey,
      );
      const startIso = formatIsoDate(startDate);
      const endIso = formatIsoDate(endDate);

      const planned = tasks.filter(
        (t) =>
          t.status !== PrismaTaskStatus.CANCELLED &&
          t.dueDate !== null &&
          t.dueDate >= startDate &&
          t.dueDate <= endDate,
      ).length;
      const completedTasksCount = tasks.filter(
        (t) =>
          t.completedAt !== null &&
          t.completedAt >= startDate &&
          t.completedAt <= endDate,
      ).length;
      const completedLogsCount = filteredLogs.filter(
        (l) => l.completedForDate >= startIso && l.completedForDate <= endIso,
      ).length;
      const completed = completedTasksCount + completedLogsCount;
      const denom = Math.max(planned, completed);
      weeklyProductivityTrend.push({
        week: weekKey,
        planned,
        completed,
        pct: denom > 0 ? Math.min(100, Math.round((completed / denom) * 100)) : 0,
      });
    }

    // 3. Monthly completion trend (last 6 months)
    const monthlyCompletionTrend: ProductivityAnalyticsDto['monthlyCompletionTrend'] = [];
    for (let m = 5; m >= 0; m--) {
      const d = new Date(
        Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth() - m, 1),
      );
      const monthKey = formatIsoDate(d).slice(0, 7);
      const { startDate, endDate } = getPeriodBounds(
        ReviewPeriodType.MONTHLY,
        monthKey,
      );
      const startIso = formatIsoDate(startDate);
      const endIso = formatIsoDate(endDate);

      const planned = tasks.filter(
        (t) =>
          t.status !== PrismaTaskStatus.CANCELLED &&
          t.dueDate !== null &&
          t.dueDate >= startDate &&
          t.dueDate <= endDate,
      ).length;
      const completed =
        tasks.filter(
          (t) =>
            t.completedAt !== null &&
            t.completedAt >= startDate &&
            t.completedAt <= endDate,
        ).length +
        filteredLogs.filter(
          (l) => l.completedForDate >= startIso && l.completedForDate <= endIso,
        ).length;
      const denom = Math.max(planned, completed);
      monthlyCompletionTrend.push({
        month: monthKey,
        planned,
        completed,
        pct: denom > 0 ? Math.min(100, Math.round((completed / denom) * 100)) : 0,
      });
    }

    // 4. Domain performance
    const domainPerformance = domains
      .map((d) => {
        const dt = tasks.filter(
          (t) => t.domainId === d.id && t.status !== PrismaTaskStatus.CANCELLED,
        );
        const completed = dt.filter(
          (t) => t.status === PrismaTaskStatus.COMPLETED,
        ).length;
        return {
          domainId: d.id,
          name: d.name,
          color: d.color,
          completed,
          total: dt.length,
          pct: dt.length > 0 ? Math.round((completed / dt.length) * 100) : 0,
        };
      })
      .filter((d) => d.total > 0 || !filters?.domainId);

    // 5. Goal achievement rate
    const goalProgresses = goals.map(
      (g) => g.manualProgressOverride ?? g.autoProgress,
    );
    const avgProgressPct =
      goals.length > 0
        ? Math.round(
            goalProgresses.reduce((a, b) => a + b, 0) / goals.length,
          )
        : 0;
    const completedGoals = goals.filter(
      (g) => g.status === PrismaGoalStatus.COMPLETED,
    ).length;

    const horizons: GoalHorizon[] = [
      GoalHorizon.YEARLY,
      GoalHorizon.QUARTERLY,
      GoalHorizon.MONTHLY,
      GoalHorizon.WEEKLY,
    ];
    const byHorizon = horizons.map((h) => {
      const hg = goals.filter(
        (g) => g.horizon === (h as unknown as PrismaGoalHorizon),
      );
      const sum = hg.reduce(
        (acc, g) => acc + (g.manualProgressOverride ?? g.autoProgress),
        0,
      );
      return {
        horizon: h,
        count: hg.length,
        avgProgressPct: hg.length > 0 ? Math.round(sum / hg.length) : 0,
      };
    });

    // 6. Planned vs Completed
    const plannedVsCompleted = {
      planned: tasks.filter((t) => t.status !== PrismaTaskStatus.CANCELLED)
        .length,
      completed: tasks.filter((t) => t.status === PrismaTaskStatus.COMPLETED)
        .length,
      overdue: tasks.filter(
        (t) =>
          t.status !== PrismaTaskStatus.COMPLETED &&
          t.status !== PrismaTaskStatus.CANCELLED &&
          t.dueDate !== null &&
          t.dueDate < today,
      ).length,
      cancelled: tasks.filter((t) => t.status === PrismaTaskStatus.CANCELLED)
        .length,
    };

    // 7. Estimated vs Actual time
    const timedTasks = tasks.filter(
      (t) => t.estimatedMinutes !== null || t.actualMinutes !== null,
    );
    const estimatedVsActualTime = {
      estimatedMinutes: timedTasks.reduce(
        (sum, t) => sum + (t.estimatedMinutes ?? 0),
        0,
      ),
      actualMinutes: timedTasks.reduce(
        (sum, t) => sum + (t.actualMinutes ?? 0),
        0,
      ),
      tasksTracked: timedTasks.length,
    };

    // 9. Annual target progress
    const annualTargetProgress = goals
      .filter((g) => g.horizon === PrismaGoalHorizon.YEARLY)
      .map((g) => ({
        id: g.id,
        title: g.title,
        domainName: g.domain?.name ?? 'General',
        progressPct: g.manualProgressOverride ?? g.autoProgress,
        status: g.status as unknown as GoalStatus,
      }));

    // 10. Project performance
    const projectPerformance = projects.map((p) => {
      const nonCancelled = p.tasks.filter(
        (t) => t.status !== PrismaTaskStatus.CANCELLED,
      );
      const completedTasks = nonCancelled.filter(
        (t) => t.status === PrismaTaskStatus.COMPLETED,
      ).length;
      const computedPct =
        nonCancelled.length > 0
          ? Math.round((completedTasks / nonCancelled.length) * 100)
          : p.status === PrismaProjectStatus.COMPLETED
            ? 100
            : 0;
      return {
        id: p.id,
        name: p.name,
        domainName: p.domain?.name ?? 'General',
        status: p.status as unknown as ProductivityProjectStatus,
        progressPct: p.manualProgress ?? computedPct,
        completedTasks,
        totalTasks: nonCancelled.length,
      };
    });

    return {
      dailyCompletionTrend,
      weeklyProductivityTrend,
      monthlyCompletionTrend,
      domainPerformance,
      goalAchievementRate: {
        totalGoals: goals.length,
        completedGoals,
        avgProgressPct,
        byHorizon,
      },
      plannedVsCompleted,
      estimatedVsActualTime,
      overdueTrend,
      annualTargetProgress,
      projectPerformance,
    };
  }

  async syncReminders(userId: string) {
    const todayStart = startOfDayUtc(new Date());
    const todayEnd = new Date(todayStart.getTime() + 86399999);
    const weekAhead = new Date(todayStart.getTime() + 7 * 86400000);
    const threeDaysAhead = new Date(todayStart.getTime() + 3 * 86400000);
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const todayIso = formatIsoDate(todayStart);

    const [dueTodayTasks, overdueTasks, upcomingGoals, upcomingMilestones, recentNotifs] =
      await Promise.all([
        this.prisma.productivityTask.findMany({
          where: {
            userId,
            status: {
              notIn: [PrismaTaskStatus.COMPLETED, PrismaTaskStatus.CANCELLED],
            },
            dueDate: { gte: todayStart, lte: todayEnd },
          },
          take: 15,
        }),
        this.prisma.productivityTask.findMany({
          where: {
            userId,
            status: {
              notIn: [PrismaTaskStatus.COMPLETED, PrismaTaskStatus.CANCELLED],
            },
            dueDate: { lt: todayStart },
          },
          take: 15,
        }),
        this.prisma.productivityGoal.findMany({
          where: {
            userId,
            status: {
              notIn: [PrismaGoalStatus.COMPLETED, PrismaGoalStatus.CANCELLED],
            },
            deadline: { gte: todayStart, lte: weekAhead },
          },
          take: 10,
        }),
        this.prisma.goalMilestone.findMany({
          where: {
            userId,
            isCompleted: false,
            dueDate: { gte: todayStart, lte: threeDaysAhead },
          },
          include: { goal: { select: { title: true } } },
          take: 10,
        }),
        this.prisma.notification.findMany({
          where: {
            userId,
            createdAt: { gte: since24h },
            type: {
              in: [
                NotificationType.TASK_DUE,
                NotificationType.TASK_OVERDUE,
                NotificationType.GOAL_DEADLINE,
                NotificationType.MILESTONE_DUE,
                NotificationType.WEEKLY_REVIEW,
              ],
            },
          },
          select: { metadata: true },
        }),
      ]);

    const existingKeys = new Set<string>();
    for (const n of recentNotifs) {
      const meta = n.metadata as Record<string, any> | null;
      if (meta && typeof meta.dedupeKey === 'string') {
        existingKeys.add(meta.dedupeKey);
      }
    }

    const toCreate: Prisma.NotificationCreateManyInput[] = [];

    for (const t of dueTodayTasks) {
      const key = `task-due:${t.id}:${todayIso}`;
      if (!existingKeys.has(key)) {
        toCreate.push({
          userId,
          type: NotificationType.TASK_DUE,
          title: `Task due today: ${t.title}`,
          body: t.startTime
            ? `Scheduled at ${t.startTime}. Open My Day to execute.`
            : 'Scheduled for completion today.',
          metadata: { dedupeKey: key, taskId: t.id, route: '/productivity/my-day' },
        });
      }
    }

    if (overdueTasks.length > 0) {
      const key = `tasks-overdue:${todayIso}`;
      if (!existingKeys.has(key)) {
        toCreate.push({
          userId,
          type: NotificationType.TASK_OVERDUE,
          title: `${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''} need attention`,
          body: `Top overdue: ${overdueTasks.slice(0, 3).map((t) => t.title).join(', ')}`,
          metadata: { dedupeKey: key, route: '/productivity/inbox' },
        });
      }
    }

    for (const g of upcomingGoals) {
      const key = `goal-deadline:${g.id}:${todayIso}`;
      if (!existingKeys.has(key)) {
        const eff = g.manualProgressOverride ?? g.autoProgress;
        toCreate.push({
          userId,
          type: NotificationType.GOAL_DEADLINE,
          title: `Goal deadline approaching: ${g.title}`,
          body: `Due ${formatIsoDate(g.deadline!)} · Currently at ${eff}% progress.`,
          metadata: { dedupeKey: key, goalId: g.id, route: '/productivity/goals' },
        });
      }
    }

    for (const ms of upcomingMilestones) {
      const key = `milestone-due:${ms.id}:${todayIso}`;
      if (!existingKeys.has(key)) {
        toCreate.push({
          userId,
          type: NotificationType.MILESTONE_DUE,
          title: `Milestone due soon: ${ms.title}`,
          body: `Goal: ${ms.goal.title} · Due ${formatIsoDate(ms.dueDate!)}.`,
          metadata: { dedupeKey: key, goalId: ms.goalId, route: '/productivity/goals' },
        });
      }
    }

    if (toCreate.length > 0) {
      await this.prisma.notification.createMany({ data: toCreate });
    }

    const notifications = await this.prisma.notification.findMany({
      where: {
        userId,
        type: {
          in: [
            NotificationType.TASK_DUE,
            NotificationType.TASK_OVERDUE,
            NotificationType.GOAL_DEADLINE,
            NotificationType.DAILY_PLANNING,
            NotificationType.WEEKLY_REVIEW,
            NotificationType.MILESTONE_DUE,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    return {
      created: toCreate.length,
      notifications,
    };
  }

  private serializeTask(t: any) {
    return {
      ...t,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      startDate: t.startDate ? t.startDate.toISOString() : null,
      recurrenceUntil: t.recurrenceUntil ? t.recurrenceUntil.toISOString() : null,
      reminderAt: t.reminderAt ? t.reminderAt.toISOString() : null,
      completedAt: t.completedAt ? t.completedAt.toISOString() : null,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  }
}
