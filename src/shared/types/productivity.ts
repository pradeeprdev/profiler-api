export enum ProductivityDomainStatus {
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum ProductivityProjectStatus {
  PLANNING = 'PLANNING',
  ACTIVE = 'ACTIVE',
  ON_HOLD = 'ON_HOLD',
  COMPLETED = 'COMPLETED',
  ARCHIVED = 'ARCHIVED',
}

export enum GoalHorizon {
  YEARLY = 'YEARLY',
  QUARTERLY = 'QUARTERLY',
  MONTHLY = 'MONTHLY',
  WEEKLY = 'WEEKLY',
}

export enum GoalStatus {
  NOT_STARTED = 'NOT_STARTED',
  IN_PROGRESS = 'IN_PROGRESS',
  AT_RISK = 'AT_RISK',
  COMPLETED = 'COMPLETED',
  PAUSED = 'PAUSED',
  CANCELLED = 'CANCELLED',
}

export enum TaskPriority {
  CRITICAL = 'CRITICAL',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export enum TaskStatus {
  BACKLOG = 'BACKLOG',
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  BLOCKED = 'BLOCKED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum MeasurementType {
  BINARY = 'BINARY',
  COUNT = 'COUNT',
  CURRENCY = 'CURRENCY',
  PERCENTAGE = 'PERCENTAGE',
  HOURS = 'HOURS',
  DISTANCE = 'DISTANCE',
  CUSTOM = 'CUSTOM',
}

export enum RecurrenceFrequency {
  NONE = 'NONE',
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  CUSTOM = 'CUSTOM',
}

export enum ReviewPeriodType {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  YEARLY = 'YEARLY',
}

export interface ProductivityDomainDto {
  id: string;
  userId: string;
  name: string;
  slug: string;
  icon: string;
  color: string;
  description: string | null;
  annualObjective: string | null;
  status: ProductivityDomainStatus;
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  stats?: {
    totalTasks: number;
    completedTasks: number;
    activeGoals: number;
    activeProjects: number;
    progressPct: number;
  };
}

export interface ProductivityProjectDto {
  id: string;
  userId: string;
  domainId: string;
  name: string;
  description: string | null;
  status: ProductivityProjectStatus;
  priority: TaskPriority;
  startDate: string | null;
  deadline: string | null;
  notes: string | null;
  manualProgress: number | null;
  computedProgress?: number;
  createdAt: string;
  updatedAt: string;
  domain?: { id: string; name: string; color: string; icon: string };
  _count?: { tasks: number; goals: number; metrics: number };
}

export interface GoalMilestoneDto {
  id: string;
  goalId: string;
  title: string;
  dueDate: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  sortOrder: number;
}

export interface ProductivityGoalDto {
  id: string;
  userId: string;
  domainId: string;
  projectId: string | null;
  parentGoalId: string | null;
  horizon: GoalHorizon;
  title: string;
  description: string | null;
  startDate: string | null;
  deadline: string | null;
  priority: TaskPriority;
  status: GoalStatus;
  measurementType: MeasurementType;
  targetValue: number | null;
  currentValue: number;
  unit: string | null;
  autoProgress: number;
  manualProgressOverride: number | null;
  effectiveProgress: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  domain?: { id: string; name: string; color: string; icon: string };
  project?: { id: string; name: string } | null;
  milestones?: GoalMilestoneDto[];
  childGoals?: ProductivityGoalDto[];
  _count?: { tasks: number; childGoals: number; milestones: number };
}

export interface TaskSubtaskDto {
  id: string;
  taskId: string;
  parentSubtaskId: string | null;
  title: string;
  isCompleted: boolean;
  sortOrder: number;
  childSubtasks?: TaskSubtaskDto[];
}

export interface ProductivityTaskDto {
  id: string;
  userId: string;
  domainId: string | null;
  projectId: string | null;
  goalId: string | null;
  title: string;
  description: string | null;
  dueDate: string | null;
  startDate: string | null;
  startTime: string | null;
  endTime: string | null;
  estimatedMinutes: number | null;
  actualMinutes: number | null;
  priority: TaskPriority;
  status: TaskStatus;
  tags: string[];
  notes: string | null;
  recurrenceFrequency: RecurrenceFrequency;
  recurrenceInterval: number;
  recurrenceWeekdays: number[];
  recurrenceUntil: string | null;
  reminderAt: string | null;
  progress: number;
  measurementType: MeasurementType;
  targetValue: number | null;
  achievedValue: number | null;
  unit: string | null;
  sortOrder: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  domain?: { id: string; name: string; color: string; icon: string } | null;
  project?: { id: string; name: string } | null;
  goal?: { id: string; title: string; horizon: GoalHorizon } | null;
  subtasks?: TaskSubtaskDto[];
  dependencies?: Array<{
    id: string;
    dependsOnTaskId: string;
    dependsOn: { id: string; title: string; status: TaskStatus };
  }>;
  isBlockedByDependencies?: boolean;
}

export interface TargetMetricDto {
  id: string;
  userId: string;
  domainId: string | null;
  projectId: string | null;
  goalId: string | null;
  name: string;
  measurementType: MeasurementType;
  unit: string | null;
  targetValue: number;
  currentValue: number;
  periodLabel: string;
  startDate: string | null;
  deadline: string | null;
  isFinancial: boolean;
  createdAt: string;
  updatedAt: string;
  domain?: { id: string; name: string; color: string } | null;
  remainingValue: number;
  achievementPct: number;
  dailyAverageRequired: number | null;
  weeklyAverageRequired: number | null;
  projectedCompletionDate: string | null;
  entries?: Array<{
    id: string;
    value: number;
    recordedAt: string;
    note: string | null;
  }>;
}

export interface HabitDto {
  id: string;
  userId: string;
  domainId: string | null;
  title: string;
  description: string | null;
  targetFrequency: string;
  targetPerPeriod: number;
  unit: string | null;
  color: string;
  isArchived: boolean;
  domain?: { id: string; name: string; color: string } | null;
  currentStreak: number;
  longestStreak: number;
  logs: Array<{
    id: string;
    logDate: string;
    completed: boolean;
    value: number;
  }>;
}

export interface ProductivityReviewDto {
  id?: string;
  periodType: ReviewPeriodType;
  periodKey: string;
  startDate: string;
  endDate: string;
  wentWell: string;
  wentWrong: string;
  lessonsLearned: string;
  improvementsNext: string;
  biggestAchievement: string;
  notes: string;
  computed: {
    plannedTasks: number;
    completedTasks: number;
    incompleteTasks: number;
    cancelledTasks: number;
    completionPct: number;
    mostProductiveDay: string | null;
    domainPerformance: Array<{
      domainId: string;
      domainName: string;
      color: string;
      totalTasks: number;
      completedTasks: number;
      completionPct: number;
    }>;
    metricAchievements: Array<{
      metricId: string;
      name: string;
      targetValue: number;
      currentValue: number;
      unit: string | null;
      measurementType: MeasurementType;
      achievementPct: number;
    }>;
    missedTasks: Array<{ id: string; title: string; dueDate: string | null }>;
  };
}

export interface CommandCenterOverviewDto {
  todayDate: string;
  todayCompletionPct: number;
  todayTotalTasks: number;
  todayCompletedTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  upcomingDeadlines: ProductivityTaskDto[];
  activeGoals: ProductivityGoalDto[];
  weeklyProgressPct: number;
  monthlyProgressPct: number;
  domainPerformance: Array<{
    id: string;
    name: string;
    color: string;
    icon: string;
    totalTasks: number;
    completedTasks: number;
    progressPct: number;
  }>;
  smartSuggestions: Array<{
    kind: 'OVERDUE' | 'CRITICAL' | 'PACE_ALERT' | 'UNBLOCKED' | 'REVIEW';
    title: string;
    subtitle: string;
    taskId?: string;
    metricId?: string;
  }>;
  metricsHighlights: TargetMetricDto[];
}

export interface ProductivityAnalyticsDto {
  dailyCompletionTrend: Array<{ date: string; completed: number; planned: number }>;
  weeklyProductivityTrend: Array<{ week: string; completed: number; planned: number; pct: number }>;
  monthlyCompletionTrend: Array<{ month: string; completed: number; planned: number; pct: number }>;
  domainPerformance: Array<{
    domainId: string;
    name: string;
    color: string;
    completed: number;
    total: number;
    pct: number;
  }>;
  goalAchievementRate: {
    totalGoals: number;
    completedGoals: number;
    avgProgressPct: number;
    byHorizon: Array<{ horizon: GoalHorizon; count: number; avgProgressPct: number }>;
  };
  plannedVsCompleted: { planned: number; completed: number; overdue: number; cancelled: number };
  estimatedVsActualTime: {
    estimatedMinutes: number;
    actualMinutes: number;
    tasksTracked: number;
  };
  overdueTrend: Array<{ date: string; overdueCount: number }>;
  annualTargetProgress: Array<{
    id: string;
    title: string;
    domainName: string;
    progressPct: number;
    status: GoalStatus;
  }>;
  projectPerformance: Array<{
    id: string;
    name: string;
    domainName: string;
    status: ProductivityProjectStatus;
    progressPct: number;
    completedTasks: number;
    totalTasks: number;
  }>;
}
