import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  AccountStatus as PrismaAccountStatus,
  Role as PrismaRole,
} from '@prisma/client';
import {
  AdminPermission,
  AppScope,
  AuthenticatedUser,
  Role,
} from '../../shared/types';
import {
  createAdminAccountSchema,
  updateAdminPermissionsSchema,
} from '../../shared/validation';
import * as bcrypt from 'bcryptjs';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Controller('admin/admins')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.SUPER_ADMIN)
@RequirePermissions(AdminPermission.ADMINS_MANAGE)
export class AdminManagementController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  async listAdmins() {
    const admins = await this.prisma.user.findMany({
      where: {
        role: { in: [PrismaRole.ADMIN, PrismaRole.SUPER_ADMIN] },
      },
      include: { adminPermissions: true },
      orderBy: { createdAt: 'desc' },
    });

    return admins.map((a) => ({
      id: a.id,
      email: a.email,
      username: a.username,
      role: a.role,
      status: a.status,
      permissions: a.adminPermissions.map((p) => p.permission),
      createdAt: a.createdAt,
      lastLoginAt: a.lastLoginAt,
    }));
  }

  @Post()
  async createAdmin(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createAdminAccountSchema))
    body: {
      fullName?: string;
      username: string;
      email: string;
      password: string;
      role: Role.ADMIN | Role.SUPER_ADMIN;
      permissions: AdminPermission[];
    },
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: body.email }, { username: body.username }] },
    });
    if (existing) {
      throw new ConflictException('Email or username already exists');
    }

    const passwordHash = await bcrypt.hash(body.password, 12);

    const created = await this.prisma.$transaction(async (tx) => {
      const admin = await tx.user.create({
        data: {
          email: body.email,
          username: body.username,
          fullName: body.fullName || body.username,
          passwordHash,
          role: body.role as unknown as PrismaRole,
          status: PrismaAccountStatus.ACTIVE,
        },
      });

      if (body.role === Role.ADMIN && body.permissions.length > 0) {
        await tx.adminPermissionGrant.createMany({
          data: body.permissions.map((permission) => ({
            userId: admin.id,
            permission,
            grantedById: actor.id,
          })),
        });
      }

      return admin;
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ADMIN_ACCOUNT_CREATE',
      targetType: 'User',
      targetId: created.id,
      metadata: { assignedRole: body.role, permissions: body.permissions },
    });

    return {
      id: created.id,
      email: created.email,
      username: created.username,
      role: created.role,
      permissions: body.permissions,
    };
  }

  @Patch(':id/permissions')
  async updateAdminPermissions(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAdminPermissionsSchema))
    body: {
      role?: Role.ADMIN | Role.SUPER_ADMIN;
      permissions: AdminPermission[];
      reason: string;
    },
  ) {
    const target = await this.prisma.user.findFirst({
      where: {
        id,
        role: { in: [PrismaRole.ADMIN, PrismaRole.SUPER_ADMIN] },
      },
    });
    if (!target) throw new NotFoundException('Admin account not found');

    await this.prisma.$transaction(async (tx) => {
      if (body.role) {
        await tx.user.update({
          where: { id },
          data: { role: body.role as unknown as PrismaRole },
        });
      }

      await tx.adminPermissionGrant.deleteMany({ where: { userId: id } });
      if (body.permissions.length > 0) {
        await tx.adminPermissionGrant.createMany({
          data: body.permissions.map((permission) => ({
            userId: id,
            permission,
            grantedById: actor.id,
          })),
        });
      }
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ADMIN_PERMISSIONS_UPDATE',
      targetType: 'User',
      targetId: id,
      reason: body.reason,
      metadata: { role: body.role ?? target.role, permissions: body.permissions },
    });

    return { id, updated: true, permissions: body.permissions };
  }

  @Post(':id/revoke')
  async revokeAdminAccess(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    if (id === actor.id) {
      throw new BadRequestException('Cannot revoke your own super admin access');
    }

    const target = await this.prisma.user.findFirst({
      where: {
        id,
        role: { in: [PrismaRole.ADMIN, PrismaRole.SUPER_ADMIN] },
      },
    });
    if (!target) throw new NotFoundException('Admin account not found');

    await this.prisma.$transaction([
      this.prisma.adminPermissionGrant.deleteMany({ where: { userId: id } }),
      this.prisma.user.update({
        where: { id },
        data: {
          status: PrismaAccountStatus.INACTIVE,
          role: PrismaRole.MEMBER,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ADMIN_ACCESS_REVOKE',
      targetType: 'User',
      targetId: id,
      reason: body?.reason || 'Revoked by SUPER_ADMIN',
    });

    return { id, revoked: true };
  }

  @Get('activity')
  async getAdminActivity() {
    return this.auditService.listRecent(100);
  }
}
