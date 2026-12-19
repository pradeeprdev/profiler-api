import { ProfileVisibility } from '../types';
import { z } from 'zod';

export const ALLOWED_AVATAR_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const updateSelfAccountSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    username: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[a-zA-Z0-9_-]+$/)
      .optional(),
    phone: z.string().trim().max(32).nullable().optional(),
    designation: z.string().trim().max(100).nullable().optional(),
    department: z.string().trim().max(100).nullable().optional(),
  })
  .strict();

export const presignAvatarSchema = z
  .object({
    filename: z.string().trim().min(1).max(180),
    contentType: z.enum(ALLOWED_AVATAR_MIME_TYPES),
    sizeBytes: z.number().int().min(1).max(MAX_AVATAR_SIZE_BYTES),
  })
  .strict();

export const confirmAvatarSchema = z
  .object({
    fileId: z.string().min(1),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(80).optional(),
    headline: z.string().trim().max(160).nullable().optional(),
    bio: z.string().trim().max(2000).nullable().optional(),
    location: z.string().trim().max(120).nullable().optional(),
    phone: z.string().trim().max(32).nullable().optional(),
    website: z.string().trim().url().max(255).nullable().optional(),
  })
  .strict();

export const updatePrivacySchema = z
  .object({
    visibility: z.nativeEnum(ProfileVisibility),
    showEmail: z.boolean().optional(),
    showPhone: z.boolean().optional(),
    allowMessagesFromNonConnections: z.boolean().optional(),
  })
  .strict();

export const experienceSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    organization: z.string().trim().min(2).max(120),
    location: z.string().trim().max(120).optional(),
    startDate: z.string().trim().min(4).max(32),
    endDate: z.string().trim().max(32).nullable().optional(),
    isCurrent: z.boolean().optional(),
    description: z.string().trim().max(2000).optional(),
  })
  .strict();

export const educationSchema = z
  .object({
    institution: z.string().trim().min(2).max(140),
    degree: z.string().trim().min(2).max(140),
    fieldOfStudy: z.string().trim().max(140).optional(),
    startYear: z.number().int().min(1950).max(2100),
    endYear: z.number().int().min(1950).max(2100).nullable().optional(),
    description: z.string().trim().max(1500).optional(),
  })
  .strict();

export const skillSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    proficiency: z.number().int().min(1).max(5).optional(),
  })
  .strict();

export const certificationSchema = z
  .object({
    name: z.string().trim().min(2).max(140),
    issuer: z.string().trim().min(2).max(140),
    issuedDate: z.string().trim().max(32).optional(),
    credentialUrl: z.string().trim().url().max(255).optional(),
  })
  .strict();

export const achievementSchema = z
  .object({
    title: z.string().trim().min(2).max(140),
    description: z.string().trim().max(1000).optional(),
    achievedDate: z.string().trim().max(32).optional(),
  })
  .strict();
