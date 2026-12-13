import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt, { type SignOptions } from 'jsonwebtoken';
import {
  ErrorCodes,
  type AuthTokenResponseDto,
  type AuthUserDto,
  type LoginInput,
  type RegisterInput,
} from '../../shared/index.js';
import { env } from '../../config/env.js';
import { sendPasswordResetEmail } from '../../lib/mailer.js';
import { Errors } from '../../lib/errors.js';
import { UsernameRecommendationEngine } from '../users/username-engine.js';
import { toAuthUserDto, type AuthRepository, type UserRecord } from './auth.repository.js';

export interface RequestMeta {
  userAgent?: string;
  ipAddress?: string;
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateOpaqueToken(): string {
  return crypto.randomBytes(48).toString('hex');
}

export class AuthService {
  private readonly usernameEngine: UsernameRecommendationEngine;

  constructor(
    private readonly repo: AuthRepository,
    private readonly jwtSecret: string = env.JWT_ACCESS_SECRET,
    private readonly accessExpiresIn: string = env.JWT_ACCESS_EXPIRES_IN,
    private readonly refreshTtlDays: number = env.REFRESH_TOKEN_TTL_DAYS,
    usernameEngine?: UsernameRecommendationEngine,
  ) {
    this.usernameEngine = usernameEngine ?? new UsernameRecommendationEngine(repo);
  }

  private signAccessToken(user: UserRecord): string {
    return jwt.sign(
      {
        sub: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
      },
      this.jwtSecret,
      { expiresIn: this.accessExpiresIn } as SignOptions,
    );
  }

  private async issueTokenPair(
    user: UserRecord,
    meta: RequestMeta,
    familyId: string = crypto.randomUUID(),
  ): Promise<AuthTokenResponseDto & { rawRefreshToken: string }> {
    const accessToken = this.signAccessToken(user);
    const rawRefreshToken = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.repo.createRefreshToken({
      userId: user.id,
      tokenHash: hashToken(rawRefreshToken),
      familyId,
      expiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      rawRefreshToken,
      user: toAuthUserDto(user),
    };
  }

  async register(
    input: RegisterInput,
    meta: RequestMeta = {},
  ): Promise<AuthTokenResponseDto & { rawRefreshToken: string }> {
    const existingEmail = await this.repo.findUserByEmailOrUsername(input.email);
    if (existingEmail) {
      throw Errors.conflict('An account with this email already exists');
    }

    const existingUsername = await this.repo.findUserByUsername(input.username);
    if (existingUsername) {
      const suggestions = await this.usernameEngine.generateVerifiedSuggestions({
        requested: input.username,
        fullName: input.displayName,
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

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const initialStatus = input.role === 'INSTRUCTOR' ? 'PENDING' : 'ACTIVE';
    const user = await this.repo.createUser({
      email: input.email,
      username: input.username,
      displayName: input.displayName,
      passwordHash,
      role: input.role,
      status: initialStatus,
    });
    this.usernameEngine.onUsernameCreated(user.username);

    if (input.role === 'INSTRUCTOR') {
      return {
        pendingApproval: true,
        message:
          'Your instructor account has been successfully registered and is awaiting Super Admin approval. You will receive access once your account is approved.',
        accessToken: '',
        rawRefreshToken: '',
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          displayName: user.displayName,
          role: user.role,
          status: user.status,
        },
      } as AuthTokenResponseDto & { rawRefreshToken: string; pendingApproval?: boolean; message?: string };
    }

    return this.issueTokenPair(user, meta);
  }

  async login(
    input: LoginInput,
    meta: RequestMeta = {},
  ): Promise<AuthTokenResponseDto & { rawRefreshToken: string }> {
    const user = await this.repo.findUserByEmailOrUsername(input.emailOrUsername);
    if (!user) {
      throw Errors.unauthorized('Invalid email/username or password');
    }

    if (user.status === 'SUSPENDED') {
      throw Errors.accountSuspended();
    }
    if (user.status === 'PENDING') {
      throw Errors.forbidden('Your instructor account is awaiting Super Admin approval.');
    }
    if (user.status === 'REJECTED') {
      throw Errors.forbidden('Your instructor account registration was rejected.');
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      throw Errors.unauthorized('Invalid email/username or password');
    }

    await this.repo.updateLastLogin(user.id, new Date());
    return this.issueTokenPair(user, meta);
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMeta = {},
  ): Promise<AuthTokenResponseDto & { rawRefreshToken: string }> {
    if (!rawRefreshToken || rawRefreshToken.length < 16) {
      throw Errors.unauthorized('Missing refresh token');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const existing = await this.repo.findRefreshTokenByHash(tokenHash);
    if (!existing) {
      throw Errors.unauthorized('Invalid refresh token');
    }

    const now = new Date();
    // Reuse detection: revoked token replay invalidates the whole family immediately
    if (existing.revokedAt !== null) {
      await this.repo.revokeRefreshTokenFamily(existing.familyId, now);
      await this.repo.writeAuditLog({
        actorId: existing.userId,
        actorRole: null,
        action: 'AUTH_TOKEN_REUSE_DETECTED',
        entityType: 'RefreshToken',
        entityId: existing.id,
        metadata: { familyId: existing.familyId },
        ipAddress: meta.ipAddress ?? null,
      });
      throw Errors.unauthorized('Refresh token reuse detected; session revoked');
    }

    if (existing.expiresAt <= now) {
      throw Errors.unauthorized('Refresh token expired');
    }

    const user = await this.repo.findUserById(existing.userId);
    if (!user) {
      throw Errors.unauthorized('Account not found');
    }
    if (user.status === 'SUSPENDED') {
      await this.repo.revokeRefreshTokenFamily(existing.familyId, now);
      throw Errors.accountSuspended();
    }

    const nextRawToken = generateOpaqueToken();
    const nextExpiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.repo.rotateRefreshToken({
      oldTokenId: existing.id,
      revokedAt: now,
      newToken: {
        userId: user.id,
        tokenHash: hashToken(nextRawToken),
        familyId: existing.familyId,
        expiresAt: nextExpiresAt,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      },
    });

    return {
      accessToken: this.signAccessToken(user),
      refreshToken: nextRawToken,
      rawRefreshToken: nextRawToken,
      user: toAuthUserDto(user),
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const existing = await this.repo.findRefreshTokenByHash(hashToken(rawRefreshToken));
    if (existing) {
      await this.repo.revokeRefreshTokenFamily(existing.familyId, new Date());
    }
  }

  async requestPasswordReset(email: string): Promise<{ debugToken?: string }> {
    const user = await this.repo.findUserByEmailOrUsername(email);
    if (!user) {
      // Anti-enumeration: never indicate whether email exists
      return {};
    }

    const rawToken = generateOpaqueToken();
    await this.repo.createPasswordResetToken({
      userId: user.id,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    await sendPasswordResetEmail(user.email, rawToken);

    return env.NODE_ENV === 'test' ? { debugToken: rawToken } : {};
  }

  async resetPassword(rawToken: string, newPassword: string): Promise<void> {
    const record = await this.repo.findPasswordResetByHash(hashToken(rawToken));
    const now = new Date();
    if (!record || record.usedAt !== null || record.expiresAt <= now) {
      throw Errors.validation('Password reset token is invalid or expired');
    }

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.repo.consumePasswordResetAndUpdatePassword({
      resetTokenId: record.id,
      userId: record.userId,
      passwordHash,
      usedAt: now,
    });
  }

  async getMe(userId: string): Promise<AuthUserDto> {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw Errors.notFound('User not found');
    }
    return toAuthUserDto(user);
  }
}
