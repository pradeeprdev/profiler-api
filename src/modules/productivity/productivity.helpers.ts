import {
  MeasurementType,
  RecurrenceFrequency,
  ReviewPeriodType,
  TaskPriority,
} from '../../shared/types';

export const DEFAULT_PRODUCTIVITY_DOMAINS = [
  {
    name: 'Career / Job',
    slug: 'career-job',
    icon: 'briefcase',
    color: '#4f46e5',
    description: 'Role growth, interview readiness, job applications, and referrals.',
  },
  {
    name: 'Business',
    slug: 'business',
    icon: 'building',
    color: '#0f766e',
    description: 'Revenue targets, product launches, marketing, and operations.',
  },
  {
    name: 'Freelancing',
    slug: 'freelancing',
    icon: 'laptop',
    color: '#0284c7',
    description: 'Portfolio development, client outreach, proposals, and delivery.',
  },
  {
    name: 'Trading / Investing',
    slug: 'trading-investing',
    icon: 'trending-up',
    color: '#b45309',
    description: 'Market study, trading journal, risk rules, and realized tracking.',
  },
  {
    name: 'Learning & Development',
    slug: 'learning-development',
    icon: 'book-open',
    color: '#7c3aed',
    description: 'Courses, system design, coding practice, and technical reading.',
  },
  {
    name: 'Personal',
    slug: 'personal',
    icon: 'user',
    color: '#475569',
    description: 'Life admin, family commitments, routines, and personal errands.',
  },
  {
    name: 'Health & Fitness',
    slug: 'health-fitness',
    icon: 'heart-pulse',
    color: '#059669',
    description: 'Workouts, sleep, nutrition, and daily energy habits.',
  },
  {
    name: 'Finance',
    slug: 'finance',
    icon: 'wallet',
    color: '#0d9488',
    description: 'Savings, investments, taxes, budgeting, and net worth milestones.',
  },
] as const;

export function slugifyDomain(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `domain-${Date.now()}`;
}

export function startOfDayUtc(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function computeMetricStats(metric: {
  targetValue: number;
  currentValue: number;
  startDate?: Date | null;
  deadline?: Date | null;
  createdAt?: Date;
}) {
  const target = metric.targetValue;
  const current = metric.currentValue;
  const remainingValue = Math.max(0, Number((target - current).toFixed(2)));
  const achievementPct =
    target > 0
      ? Math.min(100, Math.max(0, Math.round((current / target) * 100)))
      : 0;

  const now = startOfDayUtc(new Date());
  let dailyAverageRequired: number | null = null;
  let weeklyAverageRequired: number | null = null;
  let projectedCompletionDate: string | null = null;

  if (metric.deadline && remainingValue > 0) {
    const deadlineDay = startOfDayUtc(metric.deadline);
    const msPerDay = 24 * 60 * 60 * 1000;
    const daysLeft = Math.max(
      1,
      Math.ceil((deadlineDay.getTime() - now.getTime()) / msPerDay),
    );
    dailyAverageRequired = Number((remainingValue / daysLeft).toFixed(2));
    weeklyAverageRequired = Number(
      ((remainingValue / daysLeft) * 7).toFixed(2),
    );
  }

  const origin = metric.startDate || metric.createdAt;
  if (origin && current > 0 && remainingValue > 0) {
    const elapsedDays = Math.max(
      1,
      Math.ceil(
        (now.getTime() - startOfDayUtc(origin).getTime()) /
          (24 * 60 * 60 * 1000),
      ),
    );
    const pacePerDay = current / elapsedDays;
    if (pacePerDay > 0) {
      const daysNeeded = Math.ceil(remainingValue / pacePerDay);
      const projected = new Date(now.getTime() + daysNeeded * 24 * 60 * 60 * 1000);
      projectedCompletionDate = formatIsoDate(projected);
    }
  } else if (remainingValue === 0 && target > 0) {
    projectedCompletionDate = formatIsoDate(now);
  }

  return {
    remainingValue,
    achievementPct,
    dailyAverageRequired,
    weeklyAverageRequired,
    projectedCompletionDate,
  };
}

export function computeNextRecurrenceDate(
  fromDate: Date,
  frequency: RecurrenceFrequency,
  interval: number,
  weekdays: number[],
): Date | null {
  if (frequency === RecurrenceFrequency.NONE) return null;
  const step = Math.max(1, interval || 1);
  const next = new Date(fromDate.getTime());

  if (frequency === RecurrenceFrequency.DAILY) {
    next.setUTCDate(next.getUTCDate() + step);
    return next;
  }

  if (frequency === RecurrenceFrequency.MONTHLY) {
    next.setUTCMonth(next.getUTCMonth() + step);
    return next;
  }

  // WEEKLY or CUSTOM with optional weekday slots (0=Sun..6=Sat)
  if (weekdays && weekdays.length > 0) {
    const sorted = Array.from(new Set(weekdays)).sort((a, b) => a - b);
    const curDow = next.getUTCDay();
    const laterThisWeek = sorted.find((d) => d > curDow);
    if (laterThisWeek !== undefined) {
      next.setUTCDate(next.getUTCDate() + (laterThisWeek - curDow));
      return next;
    }
    const daysUntilNextCycle = 7 * step - curDow + sorted[0];
    next.setUTCDate(next.getUTCDate() + daysUntilNextCycle);
    return next;
  }

  next.setUTCDate(next.getUTCDate() + 7 * step);
  return next;
}

export function getPeriodBounds(
  periodType: ReviewPeriodType,
  periodKey: string,
): { startDate: Date; endDate: Date } {
  if (periodType === ReviewPeriodType.DAILY) {
    const start = new Date(`${periodKey}T00:00:00.000Z`);
    const end = new Date(`${periodKey}T23:59:59.999Z`);
    return { startDate: start, endDate: end };
  }

  if (periodType === ReviewPeriodType.MONTHLY) {
    const [y, m] = periodKey.split('-').map(Number);
    const start = new Date(Date.UTC(y, (m || 1) - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m || 1, 0, 23, 59, 59, 999));
    return { startDate: start, endDate: end };
  }

  if (periodType === ReviewPeriodType.YEARLY) {
    const y = Number(periodKey) || new Date().getUTCFullYear();
    return {
      startDate: new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0)),
      endDate: new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999)),
    };
  }

  // ISO Week: YYYY-Www (Monday to Sunday)
  const match = periodKey.match(/^(\d{4})-W(\d{2})$/i);
  const year = match ? Number(match[1]) : new Date().getUTCFullYear();
  const week = match ? Number(match[2]) : 1;
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Dow = jan4.getUTCDay() || 7;
  const week1Mon = new Date(jan4.getTime() - (jan4Dow - 1) * 86400000);
  const start = new Date(week1Mon.getTime() + (week - 1) * 7 * 86400000);
  const end = new Date(start.getTime() + 6 * 86400000 + 86399999);
  return { startDate: start, endDate: end };
}

export function getIsoWeekKey(date: Date): string {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeHabitStreaks(
  logs: Array<{ logDate: string; completed: boolean }>,
): { currentStreak: number; longestStreak: number } {
  const completedDates = new Set(
    logs.filter((l) => l.completed).map((l) => l.logDate),
  );
  if (completedDates.size === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const today = startOfDayUtc(new Date());
  let currentStreak = 0;
  for (let offset = 0; offset < 365; offset++) {
    const d = new Date(today.getTime() - offset * 86400000);
    const key = formatIsoDate(d);
    if (completedDates.has(key)) {
      currentStreak++;
    } else if (offset === 0) {
      // Today not checked yet shouldn't break yesterday's streak
      continue;
    } else {
      break;
    }
  }

  const sorted = Array.from(completedDates).sort();
  let longestStreak = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(`${sorted[i - 1]}T00:00:00.000Z`).getTime();
    const curr = new Date(`${sorted[i]}T00:00:00.000Z`).getTime();
    if (curr - prev === 86400000) {
      run++;
      longestStreak = Math.max(longestStreak, run);
    } else {
      run = 1;
    }
  }

  return { currentStreak, longestStreak };
}

export function parseNaturalLanguageTask(
  rawInput: string,
  domains: Array<{ id: string; name: string; slug: string }>,
) {
  let working = rawInput.trim();
  const now = startOfDayUtc(new Date());

  // Tags (#tag)
  const tags: string[] = [];
  working = working.replace(/#([a-zA-Z0-9_-]+)/g, (_, tag: string) => {
    tags.push(tag.toLowerCase());
    return '';
  });

  // Priority hints
  let priority: TaskPriority = TaskPriority.MEDIUM;
  if (/\b(critical|asap|p0)\b/i.test(working)) {
    priority = TaskPriority.CRITICAL;
    working = working.replace(/\b(priority\s+)?(critical|asap|p0)\b/gi, '');
  } else if (/\b(high priority|priority high|urgent|p1)\b/i.test(working)) {
    priority = TaskPriority.HIGH;
    working = working.replace(
      /\b(high priority|priority high|urgent|p1)\b/gi,
      '',
    );
  } else if (/\b(low priority|priority low|p3)\b/i.test(working)) {
    priority = TaskPriority.LOW;
    working = working.replace(/\b(low priority|priority low|p3)\b/gi, '');
  }

  // Estimated duration (e.g. "90m", "45 min", "2h", "1.5 hours")
  let estimatedMinutes: number | null = null;
  const durMatch = working.match(
    /\b(?:for\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i,
  );
  if (durMatch) {
    const qty = Number(durMatch[1]);
    const unit = durMatch[2].toLowerCase();
    estimatedMinutes = unit.startsWith('h')
      ? Math.round(qty * 60)
      : Math.round(qty);
    working = working.replace(durMatch[0], '');
  }

  // Domain match ("under Career", "in Business", "@Trading")
  let domainId: string | null = null;
  let matchedDomainName: string | null = null;
  const domainHintMatch = working.match(
    /\b(?:under|in|domain)\s+([a-zA-Z0-9 &/-]{2,30})$/i,
  );
  if (domainHintMatch) {
    const phrase = domainHintMatch[1].trim().toLowerCase();
    const found = domains.find(
      (d) =>
        d.name.toLowerCase() === phrase ||
        d.name.toLowerCase().includes(phrase) ||
        d.slug.includes(phrase),
    );
    if (found) {
      domainId = found.id;
      matchedDomainName = found.name;
      working = working.replace(domainHintMatch[0], '');
    }
  }
  if (!domainId) {
    for (const d of domains) {
      const firstWord = d.name.toLowerCase().split(/[\s/]+/)[0];
      if (
        firstWord &&
        firstWord.length >= 4 &&
        new RegExp(`\\b(?:under|in|for)?\\s*${firstWord}\\b`, 'i').test(working)
      ) {
        domainId = d.id;
        matchedDomainName = d.name;
        working = working.replace(
          new RegExp(`\\b(?:under|in)\\s+${firstWord}\\b`, 'gi'),
          '',
        );
        break;
      }
    }
  }

  // Due date hints
  let dueDate: string | null = null;
  const isoMatch = working.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    dueDate = isoMatch[1];
    working = working.replace(isoMatch[0], '');
  } else if (/\btoday\b/i.test(working)) {
    dueDate = formatIsoDate(now);
    working = working.replace(/\btoday\b/gi, '');
  } else if (/\btomorrow\b/i.test(working)) {
    dueDate = formatIsoDate(new Date(now.getTime() + 86400000));
    working = working.replace(/\btomorrow\b/gi, '');
  } else if (/\bnext week\b/i.test(working)) {
    dueDate = formatIsoDate(new Date(now.getTime() + 7 * 86400000));
    working = working.replace(/\bnext week\b/gi, '');
  }

  // Measurable numeric target detection (e.g. "Apply to 10 jobs", "Solve 2 DSA")
  let measurementType: MeasurementType = MeasurementType.BINARY;
  let targetValue: number | null = null;
  let unit: string | null = null;
  const numTargetMatch = working.match(
    /(₹|\$|€)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*([a-zA-Z%+]{2,20})?/,
  );
  if (numTargetMatch) {
    const currency = numTargetMatch[1];
    const num = Number(numTargetMatch[2].replace(/,/g, ''));
    const nextWord = numTargetMatch[3];
    if (currency) {
      measurementType = MeasurementType.CURRENCY;
      targetValue = num;
      unit = currency;
    } else if (num > 0 && nextWord && !/^(lpa|pm|am)$/i.test(nextWord)) {
      measurementType = MeasurementType.COUNT;
      targetValue = num;
      unit = nextWord.toLowerCase();
    }
  }

  const cleanTitle = working.replace(/\s+/g, ' ').replace(/[,\-]+$/, '').trim();

  return {
    title: cleanTitle || rawInput.trim(),
    domainId,
    domainName: matchedDomainName,
    dueDate,
    priority,
    estimatedMinutes,
    tags,
    measurementType,
    targetValue,
    unit,
    needsConfirmation: true,
  };
}
