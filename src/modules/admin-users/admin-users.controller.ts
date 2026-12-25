import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  AccountStatus as PrismaAccountStatus,
  Role as PrismaRole,
  VerificationStatus as PrismaVerificationStatus,
} from '@prisma/client';
import * as crypto from 'node:crypto';
import { CacheService } from '../../common/cache/cache.service';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireModulePermissions } from '../../common/decorators/module-permissions.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AccountStatus,
  AdminPermission,
  AppScope,
  AuthenticatedUser,
  isAdminRole,
  PermissionAction,
  PermissionModule,
  Role,
  VerificationStatus,
} from '../../shared/types';
import {
  adminSuspendUserSchema,
  adminUpdateUserSchema,
  adminUserFilterSchema,
  adminVerifyUserSchema,
  inviteUserSchema,
} from '../../shared/validation';
import { AuditService } from '../audit/audit.service';

@Controller('admin/users')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminUsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storage: StorageService,
    private readonly cache: CacheService,
  ) {}

  @Get()
  @RequirePermissions(AdminPermission.USERS_READ)
  @RequireModulePermissions({
    module: PermissionModule.USERS,
    action: PermissionAction.READ,
  })
  async listUsers(
    @Query(new ZodValidationPipe(adminUserFilterSchema))
    query: {
      search?: string;
      status?: AccountStatus;
      role?: Role;
      department?: string;
      verificationStatus?: VerificationStatus;
      sortBy: 'createdAt' | 'fullName' | 'lastLoginAt' | 'joiningDate';
      sortOrder: 'asc' | 'desc';
      page: number;
      pageSize: number;
    },
  ) {
    const where: Record<string, unknown> = {};

    if (query.status) where.status = query.status;
    if (query.role) where.role = query.role;
    if (query.verificationStatus) {
      where.verificationStatus = query.verificationStatus;
    }
    if (query.department) {
      where.department = { contains: query.department, mode: 'insensitive' };
    }
    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { username: { contains: query.search, mode: 'insensitive' } },
        { designation: { contains: query.search, mode: 'insensitive' } },
        { department: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { [query.sortBy]: query.sortOrder },
        include: {
          avatarFile: true,
          customRole: { select: { id: true, name: true } },
          _count: {
            select: { resumes: true, posts: true, resumeExports: true },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    const items = await Promise.all(
      rows.map(async (u) => ({
        id: u.id,
        email: u.email,
        username: u.username,
        fullName: u.fullName,
        phone: u.phone,
        designation: u.designation,
        department: u.department,
        avatarUrl: u.avatarFile
          ? await this.storage.getSignedDownloadUrl(
              u.avatarFile.objectKey,
              'public',
            )
          : null,
        role: u.role,
        customRoleId: u.customRoleId,
        customRoleName: u.customRole?.name ?? null,
        status: u.status,
        verificationStatus: u.verificationStatus,
        joiningDate: u.joiningDate,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        _count: u._count,
      })),
    );

    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  @Get('invitations')
  @RequirePermissions(AdminPermission.USERS_READ)
  @RequireModulePermissions({
    module: PermissionModule.USERS,
    action: PermissionAction.READ,
  })
  listInvitations() {
    return this.prisma.userInvitation.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        customRole: { select: { id: true, name: true } },
        invitedBy: { select: { id: true, username: true, fullName: true } },
      },
    });
  }

  @Post('invite')
  @RequirePermissions(AdminPermission.USERS_CREATE)
  @RequireModulePermissions({
    module: PermissionModule.USERS,
    action: PermissionAction.CREATE,
  })
  async inviteUser(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(inviteUserSchema))
    body: {
      email: string;
      fullName: string;
      role: Role;
      customRoleId?: string | null;
      designation?: string;
      department?: string;
      phone?: string;
    },
  ) {
    if (isAdminRole(body.role) && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Only SUPER_ADMIN may invite administrative accounts',
      );
    }

    if (body.customRoleId) {
      const customRole = await this.prisma.roleDefinition.findUnique({
        where: { id: body.customRoleId },
      });
      if (!customRole) {
        throw new BadRequestException('Custom role not found');
      }
      if (customRole.isAdminConsoleAllowed && actor.role !== Role.SUPER_ADMIN) {
        throw new ForbiddenException(
          'Only SUPER_ADMIN may assign admin-console roles',
        );
      }
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email: body.email },
    });
    if (existingUser) {
      throw new ConflictException('A user with this email already exists');
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');

    const invitation = await this.prisma.userInvitation.create({
      data: {
        email: body.email,
        fullName: body.fullName,
        tokenHash,
        role: body.role as unknown as PrismaRole,
        customRoleId: body.customRoleId ?? null,
        designation: body.designation ?? null,
        department: body.department ?? null,
        phone: body.phone ?? null,
        invitedById: actor.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'USER_INVITED',
      targetType: 'UserInvitation',
      targetId: invitation.id,
      metadata: { email: body.email, role: body.role },
    });

    return {
      ...invitation,
      inviteToken: rawToken,
    };
  }

  @Post('invitations/:id/revoke')
  @RequirePermissions(AdminPermission.USERS_UPDATE)
  @RequireModulePermissions({
    module: PermissionModule.USERS,
    action: PermissionAction.UPDATE,
  })
  async revokeInvitation(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const invite = await this.prisma.userInvitation.findUnique({
      where: { id },
    });
    if (!invite) throw new NotFoundException('Invitation not found');

    const updated = await this.prisma.userInvitation.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'USER_INVITATION_REVOKED',
      targetType: 'UserInvitation',
      targetId: id,
    });

    return updated;
  }

  @Get(':id')
  @RequirePermissions(AdminPermission.USERS_READ)
  @RequireModulePermissions({
    module: PermissionModule.USERS,
    action: PermissionAction.READ,
  })
  async getUserDetails(@Param('id') id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        avatarFile: true,
        customRole: true,
        profile: {
          select: {
            displayName: true,
            headline: true,
            location: true,
            visibility: true,
          },
        },
        _count: {
          select: {
            resumes: true,
            resumeExports: true,
            posts: true,
            sentConnections: true,
            receivedConnections: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const [avatarUrl, activityHistory] = await Promise.all([
      user.avatarFile
        ? this.storage.getSignedDownloadUrl(user.avatarFile.objectKey, 'public')
        : null,
      this.prisma.auditLog.findMany({
        where: { OR: [{ actorId: id }, { targetId: id }] },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      phone: user.phone,
      designation: user.designation,
      department: user.department,
      avatarUrl,
      joiningDate: user.joiningDate,
      role: user.role,
      customRoleId: user.customRoleId,
      customRoleName: user.customRole?.name ?? null,
      status: user.status,
      verificationStatus: user.verificationStatus,
      emailVerifiedAt: user.emailVerifiedAt,
      suspendedAt: user.suspendedAt,
      suspensionReason: user.suspensionReason,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      profile: user.profile,
      _count: user._count,
      activityHistory,
    };
  }

  @Patch(':id')
  @RequirePermissions(AdminPermission.USERS_UPDATE)
  @RequireModulePermissions({
    module: PermissionModule.USERS,
    action: PermissionAction.UPDATE,
  })
  async updateUser(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminUpdateUserSchema))
    body: {
      status?: AccountStatus;
      role?: Role;
      customRoleId?: string | null;
      designation?: string | null;
      department?: string | null;
      reason: string;
    },
  ) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('User not found');

    if (
      (body.role && isAdminRole(body.role)) ||
      isAdminRole(target.role)
    ) {
      if (actor.role !== Role.SUPER_ADMIN) {
        throw new ForbiddenException(
          'Only SUPER_ADMIN may modify administrative role assignments',
        );
      }
    }

    if (id === actor.id && body.status && body.status !== AccountStatus.ACTIVE) {
      throw new BadRequestException('Cannot suspend or deactivate yourself');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(body.status !== undefined
          ? {
              status: body.status as unknown as PrismaAccountStatus,
              suspendedAt:
                body.status === AccountStatus.SUSPENDED ? new Date() : null,
              suspensionReason:
                body.status === AccountStatus.SUSPENDED ? body.reason : null,
            }
          : {}),
        ...(body.role !== undefined
          ? { role: body.role as unknown as PrismaRole }
          : {}),
        ...(body.customRoleId !== undefined
          ? { customRoleId: body.customRoleId }
          : {}),
        ...(body.designation !== undefined
          ? { designation: body.designation }
          : {}),
        ...(body.department !== undefined
          ? { department: body.department }
          : {}),
      },
      select: {
        id: true,
        status: true,
        role: true,
        customRoleId: true,
        designation: true,
        department: true,
      },
    });

    await this.cache.invalidateUserAuth(id);

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'USER_UPDATED',
      targetType: 'User',
      targetId: id,
      reason: body.reason,
      metadata: {
        status: body.status,
        role: body.role,
        customRoleId: body.customRoleId,
      },
    });

    return updated;
  }

  @Post(':id/suspend')
  @RequirePermissions(AdminPermission.USERS_SUSPEND)
  async suspendUser(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminSuspendUserSchema))
    body: { reason: string },
  ) {
    return this.updateUser(actor, id, {
      status: AccountStatus.SUSPENDED,
      reason: body.reason,
    });
  }

  @Post(':id/reactivate')
  @RequirePermissions(AdminPermission.USERS_SUSPEND)
  async reactivateUser(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminSuspendUserSchema))
    body: { reason: string },
  ) {
    return this.updateUser(actor, id, {
      status: AccountStatus.ACTIVE,
      reason: body.reason,
    });
  }

  @Patch(':id/verification')
  @RequirePermissions(AdminPermission.USERS_VERIFY)
  async updateVerificationStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminVerifyUserSchema))
    body: { verificationStatus: VerificationStatus; reason: string },
  ) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('User not found');

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        verificationStatus:
          body.verificationStatus as unknown as PrismaVerificationStatus,
      },
      select: { id: true, verificationStatus: true },
    });

    await this.cache.invalidateUserAuth(id);

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'USER_VERIFICATION_UPDATE',
      targetType: 'User',
      targetId: id,
      reason: body.reason,
      metadata: { verificationStatus: body.verificationStatus },
    });

    return updated;
  }
}
