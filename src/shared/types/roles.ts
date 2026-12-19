export enum Role {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  TEAM_LEAD = 'TEAM_LEAD',
  MEMBER = 'MEMBER',
}

export enum AppScope {
  WEB = 'web',
  ADMIN = 'admin',
}

export enum PermissionModule {
  USERS = 'USERS',
  ROLES = 'ROLES',
  TEAMS = 'TEAMS',
  TASKS = 'TASKS',
  DASHBOARD = 'DASHBOARD',
  RESUMES = 'RESUMES',
  SOCIAL = 'SOCIAL',
  ANALYTICS = 'ANALYTICS',
  SETTINGS = 'SETTINGS',
  STORAGE = 'STORAGE',
  AUDIT = 'AUDIT',
  PORTFOLIO_TEMPLATES = 'PORTFOLIO_TEMPLATES',
}

export enum PermissionAction {
  CREATE = 'CREATE',
  READ = 'READ',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
}

export enum PermissionScope {
  ALL = 'ALL',
  TEAM = 'TEAM',
  OWN = 'OWN',
}

export interface ModulePermissionGrant {
  module: PermissionModule;
  action: PermissionAction;
  scope: PermissionScope;
}

export enum AdminPermission {
  DASHBOARD_READ = 'dashboard:read',
  USERS_READ = 'users:read',
  USERS_CREATE = 'users:create',
  USERS_UPDATE = 'users:update',
  USERS_SUSPEND = 'users:suspend',
  USERS_VERIFY = 'users:verify',
  ROLES_READ = 'roles:read',
  ROLES_CREATE = 'roles:create',
  ROLES_UPDATE = 'roles:update',
  ROLES_DELETE = 'roles:delete',
  RESUMES_ANALYTICS_READ = 'resumes:analytics_read',
  RESUMES_SUPPORT_READ = 'resumes:support_read',
  SOCIAL_READ = 'social:read',
  SOCIAL_MODERATE = 'social:moderate',
  MESSAGES_EXCEPTIONAL_READ = 'messages:exceptional_read',
  ANALYTICS_READ = 'analytics:read',
  SETTINGS_READ = 'settings:read',
  SETTINGS_MANAGE = 'settings:manage',
  AUDIT_READ = 'audit:read',
  ADMINS_MANAGE = 'admins:manage',
  PORTFOLIO_TEMPLATES_READ = 'portfolio_templates:read',
  PORTFOLIO_TEMPLATES_MANAGE = 'portfolio_templates:manage',
}

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermission[] = Object.values(
  AdminPermission,
);

export const ADMIN_ROLES: readonly Role[] = [Role.ADMIN, Role.SUPER_ADMIN];

export const WORKSPACE_ROLES: readonly Role[] = [
  Role.MEMBER,
  Role.TEAM_LEAD,
  Role.MANAGER,
];

export function isAdminRole(role: Role | string): boolean {
  return role === Role.ADMIN || role === Role.SUPER_ADMIN;
}

export function formatModulePermission(
  module: PermissionModule,
  action: PermissionAction,
): string {
  return `${module}:${action}`;
}
