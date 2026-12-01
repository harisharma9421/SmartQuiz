import argon2 from 'argon2';
import type { ChangePasswordInput, UpdateProfileInput } from '../../shared/index.js';
import { Errors } from '../../lib/errors.js';
import { toAuthUserDto, type AuthRepository } from '../auth/auth.repository.js';

export class UsersService {
  constructor(private readonly repo: AuthRepository) {}

  async getMyProfile(userId: string) {
    const user = await this.repo.findUserById(userId);
    if (!user) throw Errors.notFound('User not found');
    return toAuthUserDto(user);
  }

  async updateMyProfile(userId: string, input: UpdateProfileInput) {
    const existing = await this.repo.findUserById(userId);
    if (!existing) throw Errors.notFound('User not found');

    const mergedPreferences = input.preferences
      ? { ...existing.preferences, ...input.preferences }
      : undefined;

    const updated = await this.repo.updateProfile(userId, {
      displayName: input.displayName,
      bio: input.bio,
      avatarUrl: input.avatarUrl,
      preferences: mergedPreferences,
    });
    return toAuthUserDto(updated);
  }

  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await this.repo.findUserById(userId);
    if (!user) throw Errors.notFound('User not found');

    const matches = await argon2.verify(user.passwordHash, input.currentPassword);
    if (!matches) {
      throw Errors.unauthorized('Current password is incorrect');
    }

    const newHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });
    await this.repo.updatePasswordAndRevokeTokens(userId, newHash);
  }

  async getPublicProfile(username: string) {
    const user = await this.repo.findUserByUsername(username);
    if (!user || user.status === 'SUSPENDED') {
      throw Errors.notFound('User profile not found');
    }
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      totalXp: user.totalXp,
      level: user.level,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
