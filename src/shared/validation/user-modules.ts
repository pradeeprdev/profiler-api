import { ExportFormat } from '../types';
import { z } from 'zod';

export const createResumeSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    templateId: z.string().min(1),
    content: z.record(z.unknown()).default({}),
    customization: z.record(z.unknown()).default({}),
  })
  .strict();

export const updateResumeSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    templateId: z.string().min(1).optional(),
    content: z.record(z.unknown()).optional(),
    customization: z.record(z.unknown()).optional(),
    isPrimary: z.boolean().optional(),
  })
  .strict();

export const exportResumeSchema = z
  .object({
    format: z.nativeEnum(ExportFormat),
  })
  .strict();

export const createPostSchema = z
  .object({
    content: z.string().trim().min(1).max(3000),
    isPublic: z.boolean().default(true),
  })
  .strict();

export const createCommentSchema = z
  .object({
    content: z.string().trim().min(1).max(1000),
  })
  .strict();

export const createReportSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export const sendMessageSchema = z
  .object({
    recipientId: z.string().min(1),
    body: z.string().trim().min(1).max(4000),
  })
  .strict();
