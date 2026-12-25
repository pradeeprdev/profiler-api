import { z } from 'zod';
import {
  GoalHorizon,
  GoalStatus,
  MeasurementType,
  ProductivityDomainStatus,
  ProductivityProjectStatus,
  RecurrenceFrequency,
  ReviewPeriodType,
  TaskPriority,
  TaskStatus,
} from '../types/productivity';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code');

const isoDateOptional = z.string().trim().max(40).nullable().optional();

export const createDomainSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    icon: z.string().trim().min(1).max(32).default('compass'),
    color: hexColorSchema.default('#4f46e5'),
    description: z.string().trim().max(500).nullable().optional(),
    annualObjective: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const updateDomainSchema = createDomainSchema.partial().extend({
  status: z.nativeEnum(ProductivityDomainStatus).optional(),
  sortOrder: z.number().int().min(0).max(500).optional(),
});

export const createProjectSchema = z
  .object({
    domainId: z.string().uuid(),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1500).nullable().optional(),
    status: z.nativeEnum(ProductivityProjectStatus).default(ProductivityProjectStatus.ACTIVE),
    priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
    startDate: isoDateOptional,
    deadline: isoDateOptional,
    notes: z.string().trim().max(5000).nullable().optional(),
    manualProgress: z.number().int().min(0).max(100).nullable().optional(),
  })
  .strict();

export const updateProjectSchema = createProjectSchema.partial();

export const createGoalSchema = z
  .object({
    domainId: z.string().uuid(),
    projectId: z.string().uuid().nullable().optional(),
    parentGoalId: z.string().uuid().nullable().optional(),
    horizon: z.nativeEnum(GoalHorizon).default(GoalHorizon.MONTHLY),
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(2000).nullable().optional(),
    startDate: isoDateOptional,
    deadline: isoDateOptional,
    priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
    status: z.nativeEnum(GoalStatus).default(GoalStatus.NOT_STARTED),
    measurementType: z.nativeEnum(MeasurementType).default(MeasurementType.BINARY),
    targetValue: z.number().min(0).max(1_000_000_000).nullable().optional(),
    currentValue: z.number().min(-1_000_000_000).max(1_000_000_000).default(0),
    unit: z.string().trim().max(32).nullable().optional(),
    manualProgressOverride: z.number().int().min(0).max(100).nullable().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
  })
  .strict();

export const updateGoalSchema = createGoalSchema.partial();

export const createMilestoneSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    dueDate: isoDateOptional,
  })
  .strict();

export const updateMilestoneSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    dueDate: isoDateOptional,
    isCompleted: z.boolean().optional(),
  })
  .strict();

export const createTaskSchema = z
  .object({
    domainId: z.string().uuid().nullable().optional(),
    projectId: z.string().uuid().nullable().optional(),
    goalId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(3000).nullable().optional(),
    dueDate: isoDateOptional,
    startDate: isoDateOptional,
    startTime: z.string().trim().max(10).nullable().optional(),
    endTime: z.string().trim().max(10).nullable().optional(),
    estimatedMinutes: z.number().int().min(1).max(2400).nullable().optional(),
    actualMinutes: z.number().int().min(0).max(2400).nullable().optional(),
    priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
    status: z.nativeEnum(TaskStatus).default(TaskStatus.TODO),
    tags: z.array(z.string().trim().min(1).max(32)).max(15).default([]),
    notes: z.string().trim().max(5000).nullable().optional(),
    recurrenceFrequency: z.nativeEnum(RecurrenceFrequency).default(RecurrenceFrequency.NONE),
    recurrenceInterval: z.number().int().min(1).max(365).default(1),
    recurrenceWeekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    recurrenceUntil: isoDateOptional,
    reminderAt: isoDateOptional,
    progress: z.number().int().min(0).max(100).default(0),
    measurementType: z.nativeEnum(MeasurementType).default(MeasurementType.BINARY),
    targetValue: z.number().min(0).max(1_000_000_000).nullable().optional(),
    achievedValue: z.number().min(-1_000_000_000).max(1_000_000_000).nullable().optional(),
    unit: z.string().trim().max(32).nullable().optional(),
  })
  .strict();

export const updateTaskSchema = createTaskSchema.partial().extend({
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export const parseNaturalTaskSchema = z
  .object({
    input: z.string().trim().min(2).max(400),
  })
  .strict();

export const createSubtaskSchema = z
  .object({
    title: z.string().trim().min(1).max(180),
    parentSubtaskId: z.string().uuid().nullable().optional(),
  })
  .strict();

export const updateSubtaskSchema = z
  .object({
    title: z.string().trim().min(1).max(180).optional(),
    isCompleted: z.boolean().optional(),
  })
  .strict();

export const addTaskDependencySchema = z
  .object({
    dependsOnTaskId: z.string().uuid(),
  })
  .strict();

export const createMetricSchema = z
  .object({
    domainId: z.string().uuid().nullable().optional(),
    projectId: z.string().uuid().nullable().optional(),
    goalId: z.string().uuid().nullable().optional(),
    name: z.string().trim().min(2).max(120),
    measurementType: z.nativeEnum(MeasurementType).default(MeasurementType.COUNT),
    unit: z.string().trim().max(32).nullable().optional(),
    targetValue: z.number().positive().max(1_000_000_000),
    currentValue: z.number().min(-1_000_000_000).max(1_000_000_000).default(0),
    periodLabel: z.string().trim().min(2).max(40).default('Weekly'),
    startDate: isoDateOptional,
    deadline: isoDateOptional,
    isFinancial: z.boolean().default(false),
  })
  .strict();

export const updateMetricSchema = createMetricSchema.partial();

export const addMetricEntrySchema = z
  .object({
    value: z.number().min(-1_000_000_000).max(1_000_000_000),
    recordedAt: isoDateOptional,
    note: z.string().trim().max(500).nullable().optional(),
    mode: z.enum(['ADD', 'SET']).default('ADD'),
  })
  .strict();

export const createHabitSchema = z
  .object({
    domainId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).nullable().optional(),
    targetFrequency: z.enum(['DAILY', 'WEEKLY']).default('DAILY'),
    targetPerPeriod: z.number().int().min(1).max(20).default(1),
    unit: z.string().trim().max(32).nullable().optional(),
    color: hexColorSchema.default('#10b981'),
  })
  .strict();

export const updateHabitSchema = createHabitSchema.partial().extend({
  isArchived: z.boolean().optional(),
});

export const toggleHabitLogSchema = z
  .object({
    logDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    completed: z.boolean().default(true),
    value: z.number().min(0).max(10000).default(1),
    notes: z.string().trim().max(400).nullable().optional(),
  })
  .strict();

export const upsertReviewSchema = z
  .object({
    periodType: z.nativeEnum(ReviewPeriodType),
    periodKey: z.string().trim().min(4).max(20),
    wentWell: z.string().trim().max(4000).nullable().optional(),
    wentWrong: z.string().trim().max(4000).nullable().optional(),
    lessonsLearned: z.string().trim().max(4000).nullable().optional(),
    improvementsNext: z.string().trim().max(4000).nullable().optional(),
    biggestAchievement: z.string().trim().max(2000).nullable().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
  })
  .strict();
