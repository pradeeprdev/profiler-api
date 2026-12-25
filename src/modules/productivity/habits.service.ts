import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DomainsService } from './domains.service';
import { computeHabitStreaks } from './productivity.helpers';

@Injectable()
export class HabitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainsService: DomainsService,
  ) {}

  async listHabits(userId: string) {
    const habits = await this.prisma.habit.findMany({
      where: { userId, isArchived: false },
      include: {
        domain: { select: { id: true, name: true, color: true } },
        logs: { orderBy: { logDate: 'desc' }, take: 90 },
      },
      orderBy: { createdAt: 'asc' },
    });

    return habits.map((h) => ({
      ...h,
      ...computeHabitStreaks(h.logs),
    }));
  }

  async createHabit(userId: string, body: Record<string, any>) {
    if (body.domainId) await this.domainsService.assertOwner(body.domainId, userId);
    const created = await this.prisma.habit.create({
      data: {
        userId,
        domainId: body.domainId ?? null,
        title: body.title,
        description: body.description ?? null,
        targetFrequency: body.targetFrequency ?? 'DAILY',
        targetPerPeriod: body.targetPerPeriod ?? 1,
        unit: body.unit ?? null,
        color: body.color ?? '#10b981',
      },
      include: {
        domain: { select: { id: true, name: true, color: true } },
        logs: true,
      },
    });
    return { ...created, currentStreak: 0, longestStreak: 0 };
  }

  async updateHabit(id: string, userId: string, body: Record<string, any>) {
    await this.assertOwner(id, userId);
    if (body.domainId) await this.domainsService.assertOwner(body.domainId, userId);
    const updated = await this.prisma.habit.update({
      where: { id },
      data: {
        ...(body.domainId !== undefined ? { domainId: body.domainId } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(body.targetFrequency !== undefined
          ? { targetFrequency: body.targetFrequency }
          : {}),
        ...(body.targetPerPeriod !== undefined
          ? { targetPerPeriod: body.targetPerPeriod }
          : {}),
        ...(body.unit !== undefined ? { unit: body.unit } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.isArchived !== undefined
          ? { isArchived: body.isArchived }
          : {}),
      },
      include: {
        domain: { select: { id: true, name: true, color: true } },
        logs: { orderBy: { logDate: 'desc' }, take: 90 },
      },
    });
    return { ...updated, ...computeHabitStreaks(updated.logs) };
  }

  async toggleLog(
    habitId: string,
    userId: string,
    body: { logDate: string; completed: boolean; value: number; notes?: string | null },
  ) {
    await this.assertOwner(habitId, userId);
    await this.prisma.habitLog.upsert({
      where: { habitId_logDate: { habitId, logDate: body.logDate } },
      update: {
        completed: body.completed,
        value: body.value,
        notes: body.notes ?? null,
      },
      create: {
        userId,
        habitId,
        logDate: body.logDate,
        completed: body.completed,
        value: body.value,
        notes: body.notes ?? null,
      },
    });

    const refreshed = await this.prisma.habit.findUniqueOrThrow({
      where: { id: habitId },
      include: {
        domain: { select: { id: true, name: true, color: true } },
        logs: { orderBy: { logDate: 'desc' }, take: 90 },
      },
    });
    return { ...refreshed, ...computeHabitStreaks(refreshed.logs) };
  }

  async deleteHabit(id: string, userId: string) {
    await this.assertOwner(id, userId);
    await this.prisma.habit.delete({ where: { id } });
    return { deleted: true };
  }

  async assertOwner(id: string, userId: string) {
    const found = await this.prisma.habit.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('Habit not found');
    if (found.userId !== userId) {
      throw new ForbiddenException('Access denied to habit');
    }
    return found;
  }
}
