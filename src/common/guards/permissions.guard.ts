import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminPermission, AuthenticatedUser, Role } from '../../shared/types';
import {
  MODULE_PERMISSIONS_KEY,
  ModulePermissionRequirement,
} from '../decorators/module-permissions.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const requiredPermissions = this.reflector.getAllAndOverride<
      AdminPermission[]
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    const requiredModulePermissions = this.reflector.getAllAndOverride<
      ModulePermissionRequirement[]
    >(MODULE_PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    if (
      (!requiredPermissions || requiredPermissions.length === 0) &&
      (!requiredModulePermissions || requiredModulePermissions.length === 0)
    ) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;
    if (!user) {
      throw new ForbiddenException('Missing authenticated user');
    }

    if (user.role === Role.SUPER_ADMIN) {
      return true;
    }

    if (requiredPermissions && requiredPermissions.length > 0) {
      const hasLegacyPerm = requiredPermissions.every((perm) =>
        user.permissions.includes(perm),
      );
      if (!hasLegacyPerm) {
        // Also allow if matching module permission exists on RoleDefinition
        const matchedViaModule =
          requiredModulePermissions &&
          requiredModulePermissions.length > 0 &&
          requiredModulePermissions.every((req) =>
            user.modulePermissions.some(
              (mp) => mp.module === req.module && mp.action === req.action,
            ),
          );
        if (!matchedViaModule) {
          throw new ForbiddenException(
            'Missing required administrative permission',
          );
        }
      }
    }

    if (requiredModulePermissions && requiredModulePermissions.length > 0) {
      const hasModulePerms = requiredModulePermissions.every((req) =>
        user.modulePermissions.some(
          (mp) => mp.module === req.module && mp.action === req.action,
        ),
      );
      if (!hasModulePerms) {
        throw new ForbiddenException(
          'Missing required module action permission',
        );
      }
    }

    return true;
  }
}
