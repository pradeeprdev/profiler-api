import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { getAppConfig } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AccountStatus,
  AdminPermission,
  ALL_ADMIN_PERMISSIONS,
  AppScope,
  AuthenticatedUser,
  ModulePermissionGrant,
  PermissionAction,
  PermissionModule,
  PermissionScope,
  Role,
  VerificationStatus,
} from '../../shared/types';
import { StorageService } from '../storage/storage.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

interface JwtPayload {
  sub: string;
  appScope: AppScope;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }

    const token = authHeader.slice(7).trim();
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: getAppConfig().jwtAccessSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        adminPermissions: true,
        avatarFile: true,
        customRole: { include: { permissions: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }
    if (
      user.status === AccountStatus.SUSPENDED ||
      user.status === AccountStatus.INACTIVE
    ) {
      throw new ForbiddenException('Account is inactive or suspended');
    }

    const role = user.role as unknown as Role;

    const systemRoleDef = !user.customRole
      ? await this.prisma.roleDefinition.findUnique({
          where: { key: role },
          include: { permissions: true },
        })
      : null;

    const effectiveRoleDef = user.customRole ?? systemRoleDef;
    const modulePermissions: ModulePermissionGrant[] =
      effectiveRoleDef?.permissions.map(
        (p: { module: string; action: string; scope: string }) => ({
          module: p.module as unknown as PermissionModule,
          action: p.action as unknown as PermissionAction,
          scope: p.scope as unknown as PermissionScope,
        }),
      ) ?? [];

    const permissions: AdminPermission[] =
      role === Role.SUPER_ADMIN
        ? [...ALL_ADMIN_PERMISSIONS]
        : user.adminPermissions.map(
            (g: { permission: string }) => g.permission as AdminPermission,
          );

    const avatarUrl = user.avatarFile
      ? await this.storage.getSignedDownloadUrl(user.avatarFile.objectKey, 'public')
      : null;

    const isAdminConsoleAllowed =
      role === Role.SUPER_ADMIN ||
      role === Role.ADMIN ||
      Boolean(effectiveRoleDef?.isAdminConsoleAllowed);

    const authenticatedUser: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      phone: user.phone ?? null,
      designation: user.designation ?? null,
      department: user.department ?? null,
      avatarUrl,
      joiningDate: user.joiningDate.toISOString(),
      role,
      customRoleId: user.customRoleId ?? null,
      customRoleName: user.customRole?.name ?? null,
      status: user.status as unknown as AccountStatus,
      verificationStatus: user.verificationStatus as VerificationStatus,
      permissions,
      modulePermissions,
      isAdminConsoleAllowed,
      appScope: payload.appScope,
    };

    request.user = authenticatedUser;
    return true;
  }
}
