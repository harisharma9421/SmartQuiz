import { z } from 'zod';
import { Roles, type Role, type UserStatus } from '../enums.js';

export const SelfRegisterRoles = ['STUDENT', 'INSTRUCTOR'] as const;

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one digit');

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address').max(255),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(32, 'Username must be at most 32 characters')
    .regex(/^[a-z0-9_]+$/, 'Username may contain only lowercase letters, numbers, and underscores'),
  displayName: z.string().trim().min(2, 'Display name must be at least 2 characters').max(80),
  password: passwordSchema,
  role: z.enum(SelfRegisterRoles).default('STUDENT'),
});

export const loginSchema = z.object({
  emailOrUsername: z.string().trim().min(1, 'Email or username is required').max(255),
  password: z.string().min(1, 'Password is required').max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(16).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address').max(255),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Invalid reset token'),
  newPassword: passwordSchema,
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(300).nullable().optional(),
  avatarUrl: z.string().url('Avatar URL must be a valid URL').max(500).nullable().optional(),
  preferences: z
    .object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      soundFx: z.boolean().optional(),
      emailOptIn: z.boolean().optional(),
    })
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export interface AuthUserDto {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  avatarUrl: string | null;
  bio: string | null;
  totalXp: number;
  level: number;
  preferences: Record<string, unknown>;
  createdAt: string;
}

export interface AuthTokenResponseDto {
  accessToken: string;
  refreshToken?: string;
  user: AuthUserDto;
}

export { Roles };
