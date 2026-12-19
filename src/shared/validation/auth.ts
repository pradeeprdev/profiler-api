import { z } from 'zod';

/**
 * Public registration strictly accepts user credentials and profile basics.
 * .strict() rejects any attempt to inject `role`, `status`, or `permissions`.
 */
export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    username: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(
        /^[a-zA-Z0-9_-]+$/,
        'Username may only contain letters, numbers, - and _',
      ),
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(8).max(128),
    phone: z.string().trim().max(32).optional(),
    designation: z.string().trim().max(100).optional(),
    department: z.string().trim().max(100).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1).max(128),
  })
  .strict();

export const refreshTokenSchema = z
  .object({
    refreshToken: z.string().min(16),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().min(16),
    newPassword: z.string().min(8).max(128),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  })
  .strict();

export const acceptInviteSchema = z
  .object({
    token: z.string().min(16),
    username: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[a-zA-Z0-9_-]+$/),
    password: z.string().min(8).max(128),
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().max(32).optional(),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
