import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AccountStatus as PrismaAccountStatus,
  Role as PrismaRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { CacheService } from '../../common/cache/cache.service';
import { JobsService } from '../../common/jobs/jobs.service';
import { StorageService } from '../../common/storage/storage.service';
import { getAppConfig } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AccountStatus,
  AdminPermission,
  ALL_ADMIN_PERMISSIONS,
  AppScope,
  AuthResponse,
  AuthenticatedUser,
  ModulePermissionGrant,
  PermissionAction,
  PermissionModule,
  PermissionScope,
  Role,
  VerificationStatus,
} from '../../shared/types';
import {
  AcceptInviteInput,
  LoginInput,
  RegisterInput,
} from '../../shared/validation';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    private readonly storage: StorageService,
    private readonly cache: CacheService,
    private readonly jobs: JobsService,
  ) {}

  async registerUser(input: RegisterInput): Promise<AuthResponse> {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: input.email }, { username: input.username }],
      },
    });
    if (existing) {
      throw new ConflictException('Email or username is already registered');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    // Public registration ALWAYS creates a MEMBER account.
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          username: input.username,
          fullName: input.fullName,
          phone: input.phone ?? null,
          designation: input.designation ?? null,
          department: input.department ?? null,
          passwordHash,
          role: PrismaRole.MEMBER,
          status: PrismaAccountStatus.ACTIVE,
        },
        include: {
          adminPermissions: true,
          avatarFile: true,
          customRole: { include: { permissions: true } },
        },
      });

      await tx.profile.create({
        data: {
          userId: user.id,
          displayName: input.fullName,
          phone: input.phone ?? null,
        },
      });

      return user;
    });

    await this.auditService.record({
      actorId: created.id,
      actorRole: Role.MEMBER,
      action: 'USER_REGISTERED',
      targetType: 'User',
      targetId: created.id,
    });

    return this.issueSession(created, AppScope.WEB);
  }

  async loginUser(
    input: LoginInput,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthResponse> {
    const user = await this.validateCredentials(input.email, input.password);
    const isAdminOnly = await this.checkIsAdminConsoleRole(user);

    if (isAdminOnly) {
      throw new ForbiddenException(
        'Administrative accounts must sign in through the private Admin Console',
      );
    }

    this.jobs.enqueueLastLogin(user.id);
    this.jobs.enqueueAudit({
      actorId: user.id,
      actorRole: user.role as unknown as Role,
      action: 'USER_LOGIN',
      targetType: 'User',
      targetId: user.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    return this.issueSession(user, AppScope.WEB);
  }

  async loginAdmin(
    input: LoginInput,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthResponse> {
    const user = await this.validateCredentials(input.email, input.password);
    const isAdminAllowed = await this.checkIsAdminConsoleRole(user);

    if (!isAdminAllowed) {
      throw new ForbiddenException('Administrator role required');
    }

    this.jobs.enqueueLastLogin(user.id);
    this.jobs.enqueueAudit({
      actorId: user.id,
      actorRole: user.role as unknown as Role,
      action: 'ADMIN_LOGIN',
      targetType: 'User',
      targetId: user.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    return this.issueSession(user, AppScope.ADMIN);
  }

  async acceptInvitation(input: AcceptInviteInput): Promise<AuthResponse> {
    const tokenHash = this.hashToken(input.token);
    const invite = await this.prisma.userInvitation.findUnique({
      where: { tokenHash },
      include: { customRole: true },
    });

    if (!invite || invite.revokedAt || invite.acceptedAt) {
      throw new BadRequestException('Invalid or already used invitation');
    }
    if (invite.expiresAt < new Date()) {
      throw new BadRequestException('Invitation has expired');
    }

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: invite.email }, { username: input.username }],
      },
    });
    if (existing) {
      throw new ConflictException('Email or username already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: invite.email,
          username: input.username,
          fullName: input.fullName || invite.fullName,
          phone: input.phone ?? invite.phone ?? null,
          designation: invite.designation,
          department: invite.department,
          role: invite.role,
          customRoleId: invite.customRoleId,
          status: PrismaAccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          passwordHash,
        },
        include: {
          adminPermissions: true,
          avatarFile: true,
          customRole: { include: { permissions: true } },
        },
      });

      await tx.profile.create({
        data: {
          userId: user.id,
          displayName: user.fullName,
          phone: user.phone,
        },
      });

      await tx.userInvitation.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });

      return user;
    });

    await this.auditService.record({
      actorId: created.id,
      actorRole: created.role as unknown as Role,
      action: 'INVITATION_ACCEPTED',
      targetType: 'UserInvitation',
      targetId: invite.id,
    });

    const isAdminAllowed = await this.checkIsAdminConsoleRole(created);
    return this.issueSession(
      created,
      isAdminAllowed ? AppScope.ADMIN : AppScope.WEB,
    );
  }

  async requestPasswordReset(email: string): Promise<{
    message: string;
    devResetToken?: string;
  }> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    // Always return generic message to avoid email enumeration
    if (!user || user.status === PrismaAccountStatus.SUSPENDED) {
      return {
        message:
          'If an account exists for that email, password reset instructions have been generated.',
      };
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await this.auditService.record({
      actorId: user.id,
      actorRole: user.role as unknown as Role,
      action: 'PASSWORD_RESET_REQUESTED',
      targetType: 'User',
      targetId: user.id,
    });

    return {
      message:
        'If an account exists for that email, password reset instructions have been generated.',
      ...(process.env.NODE_ENV !== 'production'
        ? { devResetToken: rawToken }
        : {}),
    };
  }

  async resetPassword(token: string, newPassword: string): Promise<{ reset: boolean }> {
    const tokenHash = this.hashToken(token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.cache.invalidateUserAuth(record.userId);

    await this.auditService.record({
      actorId: record.userId,
      actorRole: record.user.role as unknown as Role,
      action: 'PASSWORD_RESET_COMPLETED',
      targetType: 'User',
      targetId: record.userId,
    });

    return { reset: true };
  }

  async refreshSession(rawRefreshToken: string): Promise<AuthResponse> {
    const tokenHash = this.hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            adminPermissions: true,
            avatarFile: true,
            customRole: { include: { permissions: true } },
          },
        },
      },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (
      stored.user.status === PrismaAccountStatus.SUSPENDED ||
      stored.user.status === PrismaAccountStatus.INACTIVE
    ) {
      throw new ForbiddenException('Account is inactive or suspended');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueSession(stored.user, stored.appScope as AppScope);
  }

  async logout(userId: string, rawRefreshToken?: string): Promise<void> {
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return;
    }

    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async checkIsAdminConsoleRole(user: {
    role: PrismaRole;
    customRole?: { isAdminConsoleAllowed: boolean } | null;
  }): Promise<boolean> {
    if (
      user.role === PrismaRole.ADMIN ||
      user.role === PrismaRole.SUPER_ADMIN
    ) {
      return true;
    }
    return Boolean(user.customRole?.isAdminConsoleAllowed);
  }

  private async validateCredentials(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        phone: true,
        designation: true,
        department: true,
        joiningDate: true,
        passwordHash: true,
        role: true,
        customRoleId: true,
        status: true,
        verificationStatus: true,
        adminPermissions: { select: { permission: true } },
        avatarFile: { select: { objectKey: true } },
        customRole: {
          select: {
            id: true,
            name: true,
            isAdminConsoleAllowed: true,
            permissions: { select: { module: true, action: true, scope: true } },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (
      user.status === PrismaAccountStatus.SUSPENDED ||
      user.status === PrismaAccountStatus.INACTIVE
    ) {
      throw new ForbiddenException('Account is inactive or suspended');
    }

    return user;
  }

  private async issueSession(
    user: {
      id: string;
      email: string;
      username: string;
      fullName: string;
      phone: string | null;
      designation: string | null;
      department: string | null;
      joiningDate: Date;
      role: PrismaRole;
      customRoleId: string | null;
      status: PrismaAccountStatus;
      verificationStatus: string;
      avatarFile: { objectKey: string } | null;
      adminPermissions: Array<{ permission: string }>;
      customRole: {
        id: string;
        name: string;
        isAdminConsoleAllowed: boolean;
        permissions: Array<{
          module: string;
          action: string;
          scope: string;
        }>;
      } | null;
    },
    appScope: AppScope,
  ): Promise<AuthResponse> {
    const cfg = getAppConfig();
    const role = user.role as unknown as Role;

    const systemRoleDef = !user.customRole
      ? (
          await this.cache.getOrSet(`role:def:${role}`, 600, () =>
            this.prisma.roleDefinition.findUnique({
              where: { key: role },
              select: {
                isAdminConsoleAllowed: true,
                permissions: {
                  select: { module: true, action: true, scope: true },
                },
              },
            }),
          )
        ).value
      : null;

    const effectiveRole = user.customRole ?? systemRoleDef;

    const modulePermissions: ModulePermissionGrant[] =
      effectiveRole?.permissions.map((p) => ({
        module: p.module as unknown as PermissionModule,
        action: p.action as unknown as PermissionAction,
        scope: p.scope as unknown as PermissionScope,
      })) ?? [];

    const permissions: AdminPermission[] =
      role === Role.SUPER_ADMIN
        ? [...ALL_ADMIN_PERMISSIONS]
        : user.adminPermissions.map((g) => g.permission as AdminPermission);

    const avatarUrl = user.avatarFile
      ? await this.storage.getSignedDownloadUrl(
          user.avatarFile.objectKey,
          'public',
        )
      : null;

    const authUser: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      phone: user.phone,
      designation: user.designation,
      department: user.department,
      avatarUrl,
      joiningDate: user.joiningDate.toISOString(),
      role,
      customRoleId: user.customRoleId,
      customRoleName: user.customRole?.name ?? null,
      status: user.status as unknown as AccountStatus,
      verificationStatus: user.verificationStatus as VerificationStatus,
      permissions,
      modulePermissions,
      isAdminConsoleAllowed:
        role === Role.SUPER_ADMIN ||
        role === Role.ADMIN ||
        Boolean(effectiveRole?.isAdminConsoleAllowed),
      appScope,
    };

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const [accessToken] = await Promise.all([
      this.jwtService.signAsync(
        { sub: user.id, role, appScope },
        {
          secret: cfg.jwtAccessSecret,
          expiresIn: cfg.jwtAccessExpiresIn as never,
        },
      ),
      this.prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: this.hashToken(rawRefreshToken),
          appScope,
          expiresAt,
        },
      }),
      this.cache.set(`auth:user:${user.id}`, authUser, 120),
    ]);

    return {
      user: authUser,
      tokens: {
        accessToken,
        refreshToken: rawRefreshToken,
      },
    };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
