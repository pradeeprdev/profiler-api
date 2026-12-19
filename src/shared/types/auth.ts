import {
  AdminPermission,
  AppScope,
  ModulePermissionGrant,
  Role,
} from './roles';
import { AccountStatus, VerificationStatus } from './enums';

export interface AuthenticatedUser {
  id: string;
  email: string;
  username: string;
  fullName: string;
  phone: string | null;
  designation: string | null;
  department: string | null;
  avatarUrl: string | null;
  joiningDate: string;
  role: Role;
  customRoleId: string | null;
  customRoleName: string | null;
  status: AccountStatus;
  verificationStatus: VerificationStatus;
  permissions: AdminPermission[];
  modulePermissions: ModulePermissionGrant[];
  isAdminConsoleAllowed: boolean;
  appScope: AppScope;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse {
  user: AuthenticatedUser;
  tokens: AuthTokens;
}
