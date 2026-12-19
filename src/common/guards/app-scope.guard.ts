import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppScope, AuthenticatedUser } from '../../shared/types';
import { APP_SCOPE_KEY } from '../decorators/app-scope.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class AppScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const requiredScope = this.reflector.getAllAndOverride<AppScope>(
      APP_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredScope) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;
    if (!user || user.appScope !== requiredScope) {
      throw new ForbiddenException(
        `Token scope '${user?.appScope ?? 'none'}' is not authorized for '${requiredScope}' application`,
      );
    }
    return true;
  }
}
