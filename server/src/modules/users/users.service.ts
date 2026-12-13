import crypto from 'node:crypto';
import argon2 from 'argon2';
import {
  ErrorCodes,
  type ChangePasswordInput,
  type CloudinaryUploadSignatureDto,
  type PublicUserProfileDto,
  type UpdateProfileInput,
  type UsernameAvailabilityDto,
} from '../../shared/index.js';
import { env } from '../../config/env.js';
import { Errors } from '../../lib/errors.js';
import { toAuthUserDto, type AuthRepository } from '../auth/auth.repository.js';
import { UsernameRecommendationEngine } from './username-engine.js';

export interface CloudinaryConfig {
  cloudName?: string;
  apiKey?: string;
  apiSecret?: string;
}

export class UsersService {
  private readonly usernameEngine: UsernameRecommendationEngine;
  private readonly cloudinaryConfig: CloudinaryConfig;

  constructor(
    private readonly repo: AuthRepository,
    usernameEngine?: UsernameRecommendationEngine,
    cloudinaryConfig?: CloudinaryConfig,
  ) {
    this.usernameEngine = usernameEngine ?? new UsernameRecommendationEngine(repo);
    this.cloudinaryConfig = cloudinaryConfig ?? {
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      apiSecret: env.CLOUDINARY_API_SECRET,
    };
  }

  async getMyProfile(userId: string) {
    const user = await this.repo.findUserById(userId);
    if (!user) throw Errors.notFound('User not found');
    return toAuthUserDto(user);
  }

  async checkUsernameAvailability(params: {
    requestedUsername: string;
    currentUserId?: string;
    fullName?: string;
    country?: string;
  }): Promise<UsernameAvailabilityDto> {
    let currentUsername: string | undefined;
    let fallbackName = params.fullName;
    let fallbackCountry = params.country;

    if (params.currentUserId) {
      const current = await this.repo.findUserById(params.currentUserId);
      if (current) {
        currentUsername = current.username;
        fallbackName ??= current.displayName;
        fallbackCountry ??= current.country ?? undefined;
      }
    }

    return this.usernameEngine.checkAvailability({
      requestedUsername: params.requestedUsername,
      currentUsername,
      fullName: fallbackName,
      country: fallbackCountry,
    });
  }

  createAvatarUploadSignature(userId: string): CloudinaryUploadSignatureDto {
    const { cloudName, apiKey, apiSecret } = this.cloudinaryConfig;
    if (!cloudName || !apiKey || !apiSecret) {
      throw Errors.validation(
        'Cloudinary credentials are not configured on the server (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET).',
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'quizpulse/avatars';
    const publicId = `avatar_${userId}`;
    const overwrite = true;

    // Cloudinary Upload API v1 requires alphabetical parameter serialization before appending apiSecret
    const stringToSign = `folder=${folder}&overwrite=true&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(stringToSign).digest('hex');

    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      cloudName,
      apiKey,
      timestamp,
      folder,
      publicId,
      overwrite,
      signature,
    };
  }

  async updateMyProfile(userId: string, input: UpdateProfileInput) {
    const existing = await this.repo.findUserById(userId);
    if (!existing) throw Errors.notFound('User not found');

    if (input.username !== undefined && input.username !== existing.username) {
      const check = await this.usernameEngine.checkAvailability({
        requestedUsername: input.username,
        currentUsername: existing.username,
        fullName: input.displayName ?? existing.displayName,
        country: input.country ?? existing.country ?? undefined,
      });

      if (!check.available) {
        throw Errors.conflict(
          check.reason ?? 'This username is already taken',
          ErrorCodes.CONFLICT,
          check.suggestions.map((suggestion) => ({
            path: 'usernameSuggestion',
            message: suggestion,
          })),
        );
      }
    }

    const mergedPreferences = input.preferences
      ? { ...existing.preferences, ...input.preferences }
      : undefined;

    try {
      const updated = await this.repo.updateProfile(userId, {
        email: input.email,
        username: input.username,
        displayName: input.displayName,
        country: input.country,
        age: input.age,
        educationStatus: input.educationStatus,
        gender: input.gender,
        quote: input.quote,
        bio: input.bio,
        avatarUrl: input.avatarUrl,
        preferences: mergedPreferences,
      });

      if (updated.username !== existing.username) {
        this.usernameEngine.onUsernameChanged(existing.username, updated.username);
      }
      return toAuthUserDto(updated);
    } catch (err) {
      const prismaErr = err as { code?: string };
      if (prismaErr?.code === 'P2002' && input.username) {
        const suggestions = await this.usernameEngine.generateVerifiedSuggestions({
          requested: input.username,
          fullName: input.displayName ?? existing.displayName,
          country: input.country ?? existing.country ?? undefined,
          excludeUsername: existing.username,
        });
        throw Errors.conflict(
          'This username is already taken',
          ErrorCodes.CONFLICT,
          suggestions.map((suggestion) => ({
            path: 'usernameSuggestion',
            message: suggestion,
          })),
        );
      }
      throw err;
    }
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

  async getPublicProfile(username: string): Promise<PublicUserProfileDto> {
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
      country: user.country,
      age: user.age,
      educationStatus: user.educationStatus,
      gender: user.gender,
      quote: user.quote,
      bio: user.bio,
      totalXp: user.totalXp,
      level: user.level,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
