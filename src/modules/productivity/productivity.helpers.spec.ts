import {
  MeasurementType,
  RecurrenceFrequency,
  ReviewPeriodType,
  TaskPriority,
} from '../../shared/types';
import {
  computeHabitStreaks,
  computeMetricStats,
  computeNextRecurrenceDate,
  getPeriodBounds,
  parseNaturalLanguageTask,
} from './productivity.helpers';

describe('ProductivityHelpers', () => {
  it('parses natural language task entry into domain, priority, duration, target and tags', () => {
    const domains = [
      { id: 'd-career', name: 'Career / Job', slug: 'career-job' },
      { id: 'd-biz', name: 'Business', slug: 'business' },
    ];

    const parsed = parseNaturalLanguageTask(
      'Apply to 10 jobs tomorrow high priority 45m #outreach under Career',
      domains,
    );

    expect(parsed.domainId).toBe('d-career');
    expect(parsed.priority).toBe(TaskPriority.HIGH);
    expect(parsed.estimatedMinutes).toBe(45);
    expect(parsed.targetValue).toBe(10);
    expect(parsed.unit).toBe('jobs');
    expect(parsed.measurementType).toBe(MeasurementType.COUNT);
    expect(parsed.tags).toEqual(['outreach']);
    expect(parsed.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(parsed.title.toLowerCase()).toContain('apply to');
  });

  it('computes KPI remaining target, daily average, and weekly average required', () => {
    const future = new Date();
    future.setUTCDate(future.getUTCDate() + 10);

    const stats = computeMetricStats({
      targetValue: 100,
      currentValue: 20,
      deadline: future,
      createdAt: new Date(Date.now() - 5 * 86400000),
    });

    expect(stats.remainingValue).toBe(80);
    expect(stats.achievementPct).toBe(20);
    expect(stats.dailyAverageRequired).toBeGreaterThanOrEqual(7.2);
    expect(stats.dailyAverageRequired).toBeLessThanOrEqual(8.5);
    expect(stats.weeklyAverageRequired).toBeGreaterThan(50);
    expect(stats.projectedCompletionDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('advances recurring task dates accurately for daily and specific weekdays', () => {
    const monday = new Date('2026-12-21T00:00:00.000Z'); // Monday (1)
    const nextDaily = computeNextRecurrenceDate(
      monday,
      RecurrenceFrequency.DAILY,
      1,
      [],
    );
    expect(nextDaily?.toISOString().slice(0, 10)).toBe('2026-12-22');

    const nextWed = computeNextRecurrenceDate(
      monday,
      RecurrenceFrequency.WEEKLY,
      1,
      [1, 3, 5],
    );
    expect(nextWed?.toISOString().slice(0, 10)).toBe('2026-12-23');
  });

  it('resolves ISO weekly review bounds Monday to Sunday', () => {
    const bounds = getPeriodBounds(ReviewPeriodType.WEEKLY, '2026-W52');
    expect(bounds.startDate.getUTCDay()).toBe(1); // Monday
    expect(bounds.endDate.getUTCDay()).toBe(0); // Sunday
  });

  it('calculates current and longest habit streaks accurately', () => {
    const today = new Date();
    const fmt = (offset: number) => {
      const d = new Date(today.getTime() - offset * 86400000);
      return d.toISOString().slice(0, 10);
    };

    const streaks = computeHabitStreaks([
      { logDate: fmt(0), completed: true },
      { logDate: fmt(1), completed: true },
      { logDate: fmt(2), completed: true },
      { logDate: fmt(5), completed: true },
      { logDate: fmt(6), completed: true },
    ]);

    expect(streaks.currentStreak).toBe(3);
    expect(streaks.longestStreak).toBe(3);
  });
});
