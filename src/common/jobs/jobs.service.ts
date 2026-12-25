import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Prisma, Role as PrismaRole } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { Role } from '../../shared/types';

export interface AsyncAuditJob {
  actorId: string;
  actorRole: Role;
  action: string;
  targetType: string;
  targetId?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AsyncLastLoginJob {
  userId: string;
  timestampIso: string;
}

const QUEUE_NAME = 'profiler-background';

@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private readonly pendingLocal = new Set<Promise<void>>();

  constructor(private readonly prisma: PrismaService) {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (redisUrl) {
      try {
        const connection = this.parseRedisConnection(redisUrl);
        this.queue = new Queue(QUEUE_NAME, { connection });
        this.worker = new Worker(
          QUEUE_NAME,
          async (job) => {
            if (job.name === 'audit-record') {
              await this.executeAuditWrite(job.data as AsyncAuditJob);
            } else if (job.name === 'user-last-login') {
              await this.executeLastLoginWrite(job.data as AsyncLastLoginJob);
            }
          },
          { connection, concurrency: 5 },
        );
        this.worker.on('failed', (job, err) => {
          this.logger.warn(
            `BullMQ job ${job?.name ?? 'unknown'} failed: ${err.message}`,
          );
        });
        this.logger.log('BullMQ background worker initialized');
      } catch (err) {
        this.logger.warn(
          `BullMQ init skipped, using async in-process dispatcher: ${
            err instanceof Error ? err.message : 'error'
          }`,
        );
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pendingLocal.size > 0) {
      await Promise.allSettled(Array.from(this.pendingLocal));
    }
    if (this.worker) await this.worker.close().catch(() => undefined);
    if (this.queue) await this.queue.close().catch(() => undefined);
  }

  enqueueAudit(job: AsyncAuditJob): void {
    if (this.queue) {
      void this.queue
        .add('audit-record', job, {
          removeOnComplete: 500,
          removeOnFail: 200,
          attempts: 3,
          backoff: { type: 'exponential', delay: 500 },
        })
        .catch((err) => {
          this.logger.warn(`Queue audit fallback: ${err.message}`);
          this.runLocal(() => this.executeAuditWrite(job));
        });
      return;
    }
    this.runLocal(() => this.executeAuditWrite(job));
  }

  enqueueLastLogin(userId: string): void {
    const payload: AsyncLastLoginJob = {
      userId,
      timestampIso: new Date().toISOString(),
    };
    if (this.queue) {
      void this.queue
        .add('user-last-login', payload, {
          removeOnComplete: 500,
          removeOnFail: 100,
          attempts: 2,
        })
        .catch(() => this.runLocal(() => this.executeLastLoginWrite(payload)));
      return;
    }
    this.runLocal(() => this.executeLastLoginWrite(payload));
  }

  private runLocal(fn: () => Promise<void>): void {
    let task: Promise<void>;
    task = new Promise<void>((resolve) => {
      setImmediate(async () => {
        try {
          await fn();
        } catch (err) {
          this.logger.warn(
            `Background job error: ${err instanceof Error ? err.message : 'unknown'}`,
          );
        } finally {
          this.pendingLocal.delete(task);
          resolve();
        }
      });
    });
    this.pendingLocal.add(task);
  }

  private async executeAuditWrite(params: AsyncAuditJob): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: params.actorId,
        actorRole: params.actorRole as unknown as PrismaRole,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? null,
        reason: params.reason ?? null,
        metadata: (params.metadata ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
      },
    });
  }

  private async executeLastLoginWrite(payload: AsyncLastLoginJob): Promise<void> {
    await this.prisma.user.update({
      where: { id: payload.userId },
      data: { lastLoginAt: new Date(payload.timestampIso) },
    });
  }

  private parseRedisConnection(redisUrl: string) {
    const u = new URL(redisUrl);
    return {
      host: u.hostname,
      port: Number(u.port || 6379),
      username: u.username || undefined,
      password: u.password || undefined,
      tls: u.protocol === 'rediss:' ? {} : undefined,
      maxRetriesPerRequest: null,
    };
  }
}
