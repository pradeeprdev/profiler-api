import { Injectable } from '@nestjs/common';
import { Prisma, Role as PrismaRole } from '@prisma/client';
import { Role } from '../../shared/types';
import { PrismaService } from '../../prisma/prisma.service';

export interface RecordAuditParams {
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

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: RecordAuditParams) {
    return this.prisma.auditLog.create({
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

  async listRecent(limit = 20) {
    return this.prisma.auditLog.findMany({
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: {
          select: { id: true, username: true, email: true, role: true },
        },
      },
    });
  }

  async listByActors(actorIds?: string[], limit = 50) {
    return this.prisma.auditLog.findMany({
      where: actorIds && actorIds.length > 0 ? { actorId: { in: actorIds } } : undefined,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: {
          select: { id: true, username: true, email: true, role: true },
        },
      },
    });
  }
}
