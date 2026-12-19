import {
  ExecutionContext,
  ForbiddenException,
  HttpException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AccountStatus,
  AdminPermission,
  AppScope,
  AuthenticatedUser,
  PermissionAction,
  PermissionModule,
  PermissionScope,
  Role,
  VerificationStatus,
} from '../../shared/types';
import { AppScopeGuard } from './app-scope.guard';
import { PermissionsGuard } from './permissions.guard';
import { RateLimitGuard } from './rate-limit.guard';
import { RolesGuard } from './roles.guard';

function mockContext(user?: AuthenticatedUser, ip = '127.0.0.1'): ExecutionContext {
  return {
    getHandler: () => (() => undefined) as never,
    getClass: () => class TestController {} as never,
    switchToHttp: () => ({
      getRequest: () => ({ user, ip, method: 'POST', url: '/auth/login' }),
    }),
  } as unknown as ExecutionContext;
}

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'user-1',
    email: 'member@example.com',
    username: 'member1',
    fullName: 'Member One',
    phone: null,
    designation: 'Software Engineer',
    department: 'Engineering',
    avatarUrl: null,
    joiningDate: new Date().toISOString(),
    role: Role.MEMBER,
    customRoleId: null,
    customRoleName: null,
    status: AccountStatus.ACTIVE,
    verificationStatus: VerificationStatus.UNVERIFIED,
    permissions: [],
    modulePermissions: [],
    isAdminConsoleAllowed: false,
    appScope: AppScope.WEB,
    ...overrides,
  };
}

describe('Centralized Phase 1 RBAC & Rate Limit Guards', () => {
  it('AppScopeGuard rejects WEB token on ADMIN route', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(AppScope.ADMIN),
    } as unknown as Reflector;

    const guard = new AppScopeGuard(reflector);
    expect(() => guard.canActivate(mockContext(makeUser()))).toThrow(
      ForbiddenException,
    );
  });

  it('RolesGuard rejects MEMBER on ADMIN/SUPER_ADMIN route', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce([Role.ADMIN, Role.SUPER_ADMIN]),
    } as unknown as Reflector;

    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(mockContext(makeUser()))).toThrow(
      ForbiddenException,
    );
  });

  it('PermissionsGuard requires granular AdminPermission or Module:Action for ADMIN', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce([AdminPermission.USERS_SUSPEND])
        .mockReturnValueOnce([
          { module: PermissionModule.USERS, action: PermissionAction.UPDATE },
        ]),
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);
    const adminWithoutPerm = makeUser({
      role: Role.ADMIN,
      appScope: AppScope.ADMIN,
      permissions: [AdminPermission.USERS_READ],
      modulePermissions: [
        {
          module: PermissionModule.USERS,
          action: PermissionAction.READ,
          scope: PermissionScope.ALL,
        },
      ],
    });
    expect(() => guard.canActivate(mockContext(adminWithoutPerm))).toThrow(
      ForbiddenException,
    );
  });

  it('PermissionsGuard allows ADMIN when matching ModulePermission exists on custom/system role', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce([AdminPermission.ROLES_CREATE])
        .mockReturnValueOnce([
          { module: PermissionModule.ROLES, action: PermissionAction.CREATE },
        ]),
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);
    const adminWithModulePerm = makeUser({
      role: Role.ADMIN,
      appScope: AppScope.ADMIN,
      permissions: [],
      modulePermissions: [
        {
          module: PermissionModule.ROLES,
          action: PermissionAction.CREATE,
          scope: PermissionScope.ALL,
        },
      ],
    });
    expect(guard.canActivate(mockContext(adminWithModulePerm))).toBe(true);
  });

  it('PermissionsGuard grants full access to SUPER_ADMIN', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce([AdminPermission.ADMINS_MANAGE])
        .mockReturnValueOnce([
          { module: PermissionModule.ROLES, action: PermissionAction.DELETE },
        ]),
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);
    const superAdmin = makeUser({
      role: Role.SUPER_ADMIN,
      appScope: AppScope.ADMIN,
      permissions: [],
    });
    expect(guard.canActivate(mockContext(superAdmin))).toBe(true);
  });

  it('RateLimitGuard blocks requests exceeding threshold', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({ limit: 2, windowSeconds: 60 }),
    } as unknown as Reflector;
    const guard = new RateLimitGuard(reflector);
    const ctx = mockContext(undefined, '10.0.0.5');

    expect(guard.canActivate(ctx)).toBe(true);
    expect(guard.canActivate(ctx)).toBe(true);
    expect(() => guard.canActivate(ctx)).toThrow(HttpException);
  });
});
