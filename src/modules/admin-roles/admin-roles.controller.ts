import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  PermissionAction as PrismaPermissionAction,
  PermissionModule as PrismaPermissionModule,
  PermissionScope as PrismaPermissionScope,
} from '@prisma/client';
import { CacheService } from '../../common/cache/cache.service';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireModulePermissions } from '../../common/decorators/module-permissions.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AdminPermission,
  AppScope,
  AuthenticatedUser,
  ModulePermissionGrant,
  PermissionAction,
  PermissionModule,
  Role,
} from '../../shared/types';
import { createRoleSchema, updateRoleSchema } from '../../shared/validation';
import { AuditService } from '../audit/audit.service';

@Controller('admin/roles')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminRolesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly cache: CacheService,
  ) {}

  @Get()
  @RequirePermissions(AdminPermission.ROLES_READ)
  @RequireModulePermissions({
    module: PermissionModule.ROLES,
    action: PermissionAction.READ,
  })
  async listRoles() {
    const roles = await this.prisma.roleDefinition.findMany({
      include: {
        permissions: true,
        _count: { select: { users: true } },
      },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    });

    const enumCounts = await this.prisma.user.groupBy({
      by: ['role'],
      where: { customRoleId: null },
      _count: { _all: true },
    });
    const enumCountMap = new Map<string, number>(
      enumCounts.map((c) => [c.role, c._count._all]),
    );

    return roles.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      isAdminConsoleAllowed: r.isAdminConsoleAllowed,
      permissions: r.permissions.map((p) => ({
        module: p.module,
        action: p.action,
        scope: p.scope,
      })),
      userCount: r.isSystem
        ? (enumCountMap.get(r.key) ?? 0) + r._count.users
        : r._count.users,
      createdAt: r.createdAt,
    }));
  }

  @Post()
  @RequirePermissions(AdminPermission.ROLES_CREATE)
  @RequireModulePermissions({
    module: PermissionModule.ROLES,
    action: PermissionAction.CREATE,
  })
  async createCustomRole(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createRoleSchema))
    body: {
      key: string;
      name: string;
      description?: string;
      isAdminConsoleAllowed: boolean;
      permissions: ModulePermissionGrant[];
    },
  ) {
    if (body.isAdminConsoleAllowed && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Only SUPER_ADMIN may create roles with Admin Console access',
      );
    }

    const existing = await this.prisma.roleDefinition.findUnique({
      where: { key: body.key },
    });
    if (existing) {
      throw new ConflictException('Role key already exists');
    }

    const created = await this.prisma.roleDefinition.create({
      data: {
        key: body.key,
        name: body.name,
        description: body.description ?? null,
        isSystem: false,
        isAdminConsoleAllowed: body.isAdminConsoleAllowed,
        permissions: {
          create: body.permissions.map((p) => ({
            module: p.module as unknown as PrismaPermissionModule,
            action: p.action as unknown as PrismaPermissionAction,
            scope: p.scope as unknown as PrismaPermissionScope,
          })),
        },
      },
      include: { permissions: true },
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'CUSTOM_ROLE_CREATED',
      targetType: 'RoleDefinition',
      targetId: created.id,
      metadata: { key: body.key, permissionCount: body.permissions.length },
    });

    return created;
  }

  @Patch(':id')
  @RequirePermissions(AdminPermission.ROLES_UPDATE)
  @RequireModulePermissions({
    module: PermissionModule.ROLES,
    action: PermissionAction.UPDATE,
  })
  async updateRole(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateRoleSchema))
    body: {
      name?: string;
      description?: string | null;
      isAdminConsoleAllowed?: boolean;
      permissions?: ModulePermissionGrant[];
      reason: string;
    },
  ) {
    const role = await this.prisma.roleDefinition.findUnique({ where: { id } });
    if (!role) throw new NotFoundException('Role not found');

    if (role.key === Role.SUPER_ADMIN) {
      throw new BadRequestException('Cannot restrict SUPER_ADMIN permissions');
    }
    if (
      body.isAdminConsoleAllowed !== undefined &&
      actor.role !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Only SUPER_ADMIN may toggle Admin Console access',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.roleDefinition.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.description !== undefined
            ? { description: body.description }
            : {}),
          ...(body.isAdminConsoleAllowed !== undefined
            ? { isAdminConsoleAllowed: body.isAdminConsoleAllowed }
            : {}),
        },
      });

      if (body.permissions) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        if (body.permissions.length > 0) {
          await tx.rolePermission.createMany({
            data: body.permissions.map((p) => ({
              roleId: id,
              module: p.module as unknown as PrismaPermissionModule,
              action: p.action as unknown as PrismaPermissionAction,
              scope: p.scope as unknown as PrismaPermissionScope,
            })),
          });
        }
      }

      return tx.roleDefinition.findUnique({
        where: { id },
        include: { permissions: true },
      });
    });

    await this.cache.invalidateRole(role.key);

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'ROLE_UPDATED',
      targetType: 'RoleDefinition',
      targetId: id,
      reason: body.reason,
      metadata: { key: role.key },
    });

    return updated;
  }

  @Delete(':id')
  @RequirePermissions(AdminPermission.ROLES_DELETE)
  @RequireModulePermissions({
    module: PermissionModule.ROLES,
    action: PermissionAction.DELETE,
  })
  async deleteCustomRole(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const role = await this.prisma.roleDefinition.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    });
    if (!role) throw new NotFoundException('Role not found');
    if (role.isSystem) {
      throw new BadRequestException('System default roles cannot be deleted');
    }
    if (role._count.users > 0) {
      throw new BadRequestException(
        'Cannot delete a role currently assigned to users',
      );
    }

    await this.prisma.roleDefinition.delete({ where: { id } });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'CUSTOM_ROLE_DELETED',
      targetType: 'RoleDefinition',
      targetId: id,
      metadata: { key: role.key },
    });

    return { deleted: true };
  }
}
