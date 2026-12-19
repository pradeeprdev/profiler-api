import {
  AccountStatus,
  AdminPermission,
  PermissionAction,
  PermissionModule,
  PermissionScope,
  ReportStatus,
  Role,
  VerificationStatus,
} from '../types';
import { z } from 'zod';

export const adminUserFilterSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.nativeEnum(AccountStatus).optional(),
  role: z.nativeEnum(Role).optional(),
  department: z.string().trim().max(100).optional(),
  verificationStatus: z.nativeEnum(VerificationStatus).optional(),
  sortBy: z
    .enum(['createdAt', 'fullName', 'lastLoginAt', 'joiningDate'])
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const inviteUserSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    fullName: z.string().trim().min(2).max(100),
    role: z.nativeEnum(Role).default(Role.MEMBER),
    customRoleId: z.string().min(1).nullable().optional(),
    designation: z.string().trim().max(100).optional(),
    department: z.string().trim().max(100).optional(),
    phone: z.string().trim().max(32).optional(),
  })
  .strict();

export const adminUpdateUserSchema = z
  .object({
    status: z.nativeEnum(AccountStatus).optional(),
    role: z.nativeEnum(Role).optional(),
    customRoleId: z.string().min(1).nullable().optional(),
    designation: z.string().trim().max(100).nullable().optional(),
    department: z.string().trim().max(100).nullable().optional(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const modulePermissionItemSchema = z
  .object({
    module: z.nativeEnum(PermissionModule),
    action: z.nativeEnum(PermissionAction),
    scope: z.nativeEnum(PermissionScope).default(PermissionScope.ALL),
  })
  .strict();

export const createRoleSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(2)
      .max(48)
      .regex(/^[A-Z0-9_]+$/, 'Role key must be UPPER_SNAKE_CASE'),
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(300).optional(),
    isAdminConsoleAllowed: z.boolean().default(false),
    permissions: z.array(modulePermissionItemSchema).default([]),
  })
  .strict();

export const updateRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(300).nullable().optional(),
    isAdminConsoleAllowed: z.boolean().optional(),
    permissions: z.array(modulePermissionItemSchema).optional(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const adminSuspendUserSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export const adminVerifyUserSchema = z
  .object({
    verificationStatus: z.nativeEnum(VerificationStatus),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const adminModerationDecisionSchema = z
  .object({
    status: z.nativeEnum(ReportStatus),
    removeContent: z.boolean().default(false),
    suspendAuthor: z.boolean().default(false),
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export const adminExceptionalAccessSchema = z
  .object({
    reason: z.string().trim().min(10).max(500),
    ticketRef: z.string().trim().min(2).max(100).optional(),
  })
  .strict();

export const createAdminAccountSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    username: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[a-zA-Z0-9_-]+$/),
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(12).max(128),
    role: z.enum([Role.ADMIN, Role.SUPER_ADMIN]),
    permissions: z.array(z.nativeEnum(AdminPermission)).default([]),
  })
  .strict();

export const updateAdminPermissionsSchema = z
  .object({
    role: z.enum([Role.ADMIN, Role.SUPER_ADMIN]).optional(),
    permissions: z.array(z.nativeEnum(AdminPermission)),
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export const updatePlatformSettingSchema = z
  .object({
    value: z.unknown(),
    description: z.string().trim().max(300).optional(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const upsertResumeTemplateSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9-]+$/),
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(500).optional(),
    category: z.string().trim().min(2).max(50).default('professional'),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();
