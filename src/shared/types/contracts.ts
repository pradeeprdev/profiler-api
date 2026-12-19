import {
  AccountStatus,
  ExportFormat,
  ProfileVisibility,
  ReportStatus,
  ReportTargetType,
  VerificationStatus,
} from './enums';
import {
  AdminPermission,
  ModulePermissionGrant,
  Role,
} from './roles';

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface UserSummary {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  designation: string | null;
  department: string | null;
  avatarUrl: string | null;
  role: Role;
  customRoleId: string | null;
  customRoleName: string | null;
  status: AccountStatus;
  verificationStatus: VerificationStatus;
  joiningDate: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface UserInvitationSummary {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  customRoleId: string | null;
  designation: string | null;
  department: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  inviteToken?: string;
}

export interface RoleDefinitionSummary {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isAdminConsoleAllowed: boolean;
  permissions: ModulePermissionGrant[];
  userCount: number;
  createdAt: string;
}

export interface ProfileSummary {
  id: string;
  userId: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  location: string | null;
  phone: string | null;
  website: string | null;
  visibility: ProfileVisibility;
}

export interface ResumeSummary {
  id: string;
  userId: string;
  title: string;
  templateId: string;
  exportCount: number;
  updatedAt: string;
}

export interface ResumeAnalyticsOverview {
  totalResumesCreated: number;
  totalResumesDownloaded: number;
  exportsByFormat: Record<ExportFormat, number>;
  popularTemplates: Array<{
    templateId: string;
    templateName: string;
    resumeCount: number;
    exportCount: number;
  }>;
}

export interface AdminDashboardMetrics {
  totalRegisteredUsers: number;
  activeUsers: number;
  newRegistrationsToday: number;
  growth: {
    daily: number;
    weekly: number;
    monthly: number;
  };
  totalResumesCreated: number;
  totalResumesDownloaded: number;
  totalPosts: number;
  engagementMetrics: {
    totalLikes: number;
    totalComments: number;
    totalShares: number;
    totalConnections: number;
  };
  recentAdminActivity: AuditLogEntry[];
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorUsername?: string;
  actorRole: Role;
  action: string;
  targetType: string;
  targetId: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ContentReportSummary {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  status: ReportStatus;
  reporterId: string;
  createdAt: string;
}

export interface AdminAccountSummary {
  id: string;
  email: string;
  username: string;
  fullName: string;
  role: Role;
  status: AccountStatus;
  permissions: AdminPermission[];
  createdAt: string;
  lastLoginAt: string | null;
}
