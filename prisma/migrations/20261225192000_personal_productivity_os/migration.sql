-- CreateEnum
CREATE TYPE "ProductivityDomainStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ProductivityProjectStatus" AS ENUM ('PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "GoalHorizon" AS ENUM ('YEARLY', 'QUARTERLY', 'MONTHLY', 'WEEKLY');

-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'AT_RISK', 'COMPLETED', 'PAUSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('BACKLOG', 'TODO', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MeasurementType" AS ENUM ('BINARY', 'COUNT', 'CURRENCY', 'PERCENTAGE', 'HOURS', 'DISTANCE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "RecurrenceFrequency" AS ENUM ('NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ReviewPeriodType" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'TASK_DUE';
ALTER TYPE "NotificationType" ADD VALUE 'TASK_OVERDUE';
ALTER TYPE "NotificationType" ADD VALUE 'GOAL_DEADLINE';
ALTER TYPE "NotificationType" ADD VALUE 'DAILY_PLANNING';
ALTER TYPE "NotificationType" ADD VALUE 'WEEKLY_REVIEW';
ALTER TYPE "NotificationType" ADD VALUE 'MILESTONE_DUE';

-- CreateTable
CREATE TABLE "ProductivityDomain" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'compass',
    "color" TEXT NOT NULL DEFAULT '#4f46e5',
    "description" TEXT,
    "annualObjective" TEXT,
    "status" "ProductivityDomainStatus" NOT NULL DEFAULT 'ACTIVE',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductivityDomain_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductivityProject" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domainId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "ProductivityProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "startDate" TIMESTAMP(3),
    "deadline" TIMESTAMP(3),
    "notes" TEXT,
    "manualProgress" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductivityProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductivityGoal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domainId" TEXT NOT NULL,
    "projectId" TEXT,
    "parentGoalId" TEXT,
    "horizon" "GoalHorizon" NOT NULL DEFAULT 'MONTHLY',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "startDate" TIMESTAMP(3),
    "deadline" TIMESTAMP(3),
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "GoalStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "measurementType" "MeasurementType" NOT NULL DEFAULT 'BINARY',
    "targetValue" DOUBLE PRECISION,
    "currentValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unit" TEXT,
    "autoProgress" INTEGER NOT NULL DEFAULT 0,
    "manualProgressOverride" INTEGER,
    "notes" TEXT,
    "attachmentsJson" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductivityGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoalMilestone" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3),
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GoalMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductivityTask" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domainId" TEXT,
    "projectId" TEXT,
    "goalId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "dueDate" TIMESTAMP(3),
    "startDate" TIMESTAMP(3),
    "startTime" TEXT,
    "endTime" TEXT,
    "estimatedMinutes" INTEGER,
    "actualMinutes" INTEGER,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "attachmentsJson" JSONB NOT NULL DEFAULT '[]',
    "recurrenceFrequency" "RecurrenceFrequency" NOT NULL DEFAULT 'NONE',
    "recurrenceInterval" INTEGER NOT NULL DEFAULT 1,
    "recurrenceWeekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "recurrenceUntil" TIMESTAMP(3),
    "reminderAt" TIMESTAMP(3),
    "progress" INTEGER NOT NULL DEFAULT 0,
    "measurementType" "MeasurementType" NOT NULL DEFAULT 'BINARY',
    "targetValue" DOUBLE PRECISION,
    "achievedValue" DOUBLE PRECISION,
    "unit" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductivityTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskSubtask" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "parentSubtaskId" TEXT,
    "title" TEXT NOT NULL,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskSubtask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskDependency" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "dependsOnTaskId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskDependency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskCompletionLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "completedForDate" TEXT NOT NULL,
    "actualMinutes" INTEGER,
    "valueRecorded" DOUBLE PRECISION,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskCompletionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Habit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domainId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "targetFrequency" TEXT NOT NULL DEFAULT 'DAILY',
    "targetPerPeriod" INTEGER NOT NULL DEFAULT 1,
    "unit" TEXT,
    "color" TEXT NOT NULL DEFAULT '#10b981',
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Habit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HabitLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "logDate" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT true,
    "value" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HabitLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TargetMetric" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domainId" TEXT,
    "projectId" TEXT,
    "goalId" TEXT,
    "name" TEXT NOT NULL,
    "measurementType" "MeasurementType" NOT NULL DEFAULT 'COUNT',
    "unit" TEXT,
    "targetValue" DOUBLE PRECISION NOT NULL,
    "currentValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "periodLabel" TEXT NOT NULL DEFAULT 'Weekly',
    "startDate" TIMESTAMP(3),
    "deadline" TIMESTAMP(3),
    "isFinancial" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TargetMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetricEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetricEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductivityReview" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodType" "ReviewPeriodType" NOT NULL,
    "periodKey" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "summaryJson" JSONB NOT NULL DEFAULT '{}',
    "wentWell" TEXT,
    "wentWrong" TEXT,
    "lessonsLearned" TEXT,
    "improvementsNext" TEXT,
    "biggestAchievement" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductivityReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductivityDomain_userId_status_sortOrder_idx" ON "ProductivityDomain"("userId", "status", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ProductivityDomain_userId_slug_key" ON "ProductivityDomain"("userId", "slug");

-- CreateIndex
CREATE INDEX "ProductivityProject_userId_domainId_status_idx" ON "ProductivityProject"("userId", "domainId", "status");

-- CreateIndex
CREATE INDEX "ProductivityProject_userId_deadline_idx" ON "ProductivityProject"("userId", "deadline");

-- CreateIndex
CREATE INDEX "ProductivityGoal_userId_domainId_horizon_idx" ON "ProductivityGoal"("userId", "domainId", "horizon");

-- CreateIndex
CREATE INDEX "ProductivityGoal_userId_parentGoalId_idx" ON "ProductivityGoal"("userId", "parentGoalId");

-- CreateIndex
CREATE INDEX "ProductivityGoal_userId_deadline_idx" ON "ProductivityGoal"("userId", "deadline");

-- CreateIndex
CREATE INDEX "GoalMilestone_userId_goalId_sortOrder_idx" ON "GoalMilestone"("userId", "goalId", "sortOrder");

-- CreateIndex
CREATE INDEX "ProductivityTask_userId_status_dueDate_idx" ON "ProductivityTask"("userId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "ProductivityTask_userId_domainId_dueDate_idx" ON "ProductivityTask"("userId", "domainId", "dueDate");

-- CreateIndex
CREATE INDEX "ProductivityTask_userId_projectId_idx" ON "ProductivityTask"("userId", "projectId");

-- CreateIndex
CREATE INDEX "ProductivityTask_userId_goalId_idx" ON "ProductivityTask"("userId", "goalId");

-- CreateIndex
CREATE INDEX "TaskSubtask_userId_taskId_sortOrder_idx" ON "TaskSubtask"("userId", "taskId", "sortOrder");

-- CreateIndex
CREATE INDEX "TaskDependency_userId_taskId_idx" ON "TaskDependency"("userId", "taskId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskDependency_taskId_dependsOnTaskId_key" ON "TaskDependency"("taskId", "dependsOnTaskId");

-- CreateIndex
CREATE INDEX "TaskCompletionLog_userId_completedForDate_idx" ON "TaskCompletionLog"("userId", "completedForDate");

-- CreateIndex
CREATE INDEX "TaskCompletionLog_taskId_completedForDate_idx" ON "TaskCompletionLog"("taskId", "completedForDate");

-- CreateIndex
CREATE INDEX "Habit_userId_isArchived_idx" ON "Habit"("userId", "isArchived");

-- CreateIndex
CREATE INDEX "HabitLog_userId_logDate_idx" ON "HabitLog"("userId", "logDate");

-- CreateIndex
CREATE UNIQUE INDEX "HabitLog_habitId_logDate_key" ON "HabitLog"("habitId", "logDate");

-- CreateIndex
CREATE INDEX "TargetMetric_userId_domainId_idx" ON "TargetMetric"("userId", "domainId");

-- CreateIndex
CREATE INDEX "TargetMetric_userId_deadline_idx" ON "TargetMetric"("userId", "deadline");

-- CreateIndex
CREATE INDEX "MetricEntry_userId_metricId_recordedAt_idx" ON "MetricEntry"("userId", "metricId", "recordedAt");

-- CreateIndex
CREATE INDEX "ProductivityReview_userId_periodType_startDate_idx" ON "ProductivityReview"("userId", "periodType", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProductivityReview_userId_periodType_periodKey_key" ON "ProductivityReview"("userId", "periodType", "periodKey");

-- AddForeignKey
ALTER TABLE "ProductivityDomain" ADD CONSTRAINT "ProductivityDomain_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityProject" ADD CONSTRAINT "ProductivityProject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityProject" ADD CONSTRAINT "ProductivityProject_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "ProductivityDomain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityGoal" ADD CONSTRAINT "ProductivityGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityGoal" ADD CONSTRAINT "ProductivityGoal_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "ProductivityDomain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityGoal" ADD CONSTRAINT "ProductivityGoal_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ProductivityProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityGoal" ADD CONSTRAINT "ProductivityGoal_parentGoalId_fkey" FOREIGN KEY ("parentGoalId") REFERENCES "ProductivityGoal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalMilestone" ADD CONSTRAINT "GoalMilestone_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoalMilestone" ADD CONSTRAINT "GoalMilestone_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "ProductivityGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityTask" ADD CONSTRAINT "ProductivityTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityTask" ADD CONSTRAINT "ProductivityTask_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "ProductivityDomain"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityTask" ADD CONSTRAINT "ProductivityTask_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ProductivityProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityTask" ADD CONSTRAINT "ProductivityTask_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "ProductivityGoal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskSubtask" ADD CONSTRAINT "TaskSubtask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskSubtask" ADD CONSTRAINT "TaskSubtask_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ProductivityTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskSubtask" ADD CONSTRAINT "TaskSubtask_parentSubtaskId_fkey" FOREIGN KEY ("parentSubtaskId") REFERENCES "TaskSubtask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskDependency" ADD CONSTRAINT "TaskDependency_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ProductivityTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskDependency" ADD CONSTRAINT "TaskDependency_dependsOnTaskId_fkey" FOREIGN KEY ("dependsOnTaskId") REFERENCES "ProductivityTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletionLog" ADD CONSTRAINT "TaskCompletionLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletionLog" ADD CONSTRAINT "TaskCompletionLog_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ProductivityTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "ProductivityDomain"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitLog" ADD CONSTRAINT "HabitLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HabitLog" ADD CONSTRAINT "HabitLog_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TargetMetric" ADD CONSTRAINT "TargetMetric_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TargetMetric" ADD CONSTRAINT "TargetMetric_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "ProductivityDomain"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TargetMetric" ADD CONSTRAINT "TargetMetric_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "ProductivityProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TargetMetric" ADD CONSTRAINT "TargetMetric_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "ProductivityGoal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetricEntry" ADD CONSTRAINT "MetricEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetricEntry" ADD CONSTRAINT "MetricEntry_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "TargetMetric"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductivityReview" ADD CONSTRAINT "ProductivityReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row Level Security (RLS) for Personal Operating System tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'ProductivityDomain',
    'ProductivityProject',
    'ProductivityGoal',
    'GoalMilestone',
    'ProductivityTask',
    'TaskSubtask',
    'TaskDependency',
    'TaskCompletionLog',
    'Habit',
    'HabitLog',
    'TargetMetric',
    'MetricEntry',
    'ProductivityReview'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING ("userId" = COALESCE(NULLIF(current_setting(''app.current_user_id'', true), ''''), auth.uid()::text)) WITH CHECK ("userId" = COALESCE(NULLIF(current_setting(''app.current_user_id'', true), ''''), auth.uid()::text))',
      tbl || '_owner_isolation',
      tbl
    );
  END LOOP;
END $$;
