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
import { CacheService } from '../cache/cache.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { markAuthTiming } from '../observability/performance.store';
import { StorageService } from '../storage/storage.service';

interface JwtPayload {
  sub: string;
  appScope: AppScope;
}

const AUTH_USER_CACHE_TTL_SEC = 120;
const ROLE_DEF_CACHE_TTL_SEC = 600;

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly cache: CacheService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const authStart = performance.now();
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

    const { value: cachedBaseUser, cacheHit } =
      await this.cache.getOrSet<AuthenticatedUser | null>(
        `auth:user:${payload.sub}`,
        AUTH_USER_CACHE_TTL_SEC,
        async () => {
          const user = await this.prisma.user.findUnique({
            where: { id: payload.sub },
            select: {
              id: true,
              email: true,
              username: true,
              fullName: true,
              phone: true,
              designation: true,
              department: true,
              joiningDate: true,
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
                  permissions: {
                    select: { module: true, action: true, scope: true },
                  },
                },
              },
            },
          });

          if (!user) {
            return null;
          }

          const role = user.role as unknown as Role;

          const systemRoleDef = !user.customRole
            ? (
                await this.cache.getOrSet(
                  `role:def:${role}`,
                  ROLE_DEF_CACHE_TTL_SEC,
                  () =>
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
            ? await this.storage.getSignedDownloadUrl(
                user.avatarFile.objectKey,
                'public',
              )
            : null;

          const isAdminConsoleAllowed =
            role === Role.SUPER_ADMIN ||
            role === Role.ADMIN ||
            Boolean(effectiveRoleDef?.isAdminConsoleAllowed);

          return {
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
        },
      );

    markAuthTiming(performance.now() - authStart, cacheHit);

    if (!cachedBaseUser) {
      throw new UnauthorizedException('Account no longer exists');
    }
    if (
      cachedBaseUser.status === AccountStatus.SUSPENDED ||
      cachedBaseUser.status === AccountStatus.INACTIVE
    ) {
      throw new ForbiddenException('Account is inactive or suspended');
    }

    request.user = {
      ...cachedBaseUser,
      appScope: payload.appScope,
    } satisfies AuthenticatedUser;
    return true;
  }
}
