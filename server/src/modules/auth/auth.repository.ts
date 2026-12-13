import type { PrismaClient, Role, UserStatus } from '@prisma/client';
import type { AuthUserDto, EducationStatus, GenderOption } from '../../shared/index.js';

export interface UserRecord {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  avatarUrl: string | null;
  country: string | null;
  age: number | null;
  educationStatus: EducationStatus | null;
  gender: GenderOption | null;
  quote: string | null;
  bio: string | null;
  preferences: Record<string, unknown>;
  totalXp: number;
  level: number;
  createdAt: Date;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
}

export interface AuthRepository {
  findUserByEmailOrUsername(emailOrUsername: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  findUserByUsername(username: string): Promise<UserRecord | null>;
  listUsernames(): Promise<string[]>;
  findExistingUsernames(usernames: string[]): Promise<string[]>;
  findUserStatusById(id: string): Promise<'ACTIVE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | null>;
  createUser(input: {
    email: string;
    username: string;
    displayName: string;
    passwordHash: string;
    role: 'STUDENT' | 'INSTRUCTOR';
    status?: 'ACTIVE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  }): Promise<UserRecord>;
  updateLastLogin(userId: string, at: Date): Promise<void>;
  updateProfile(
    userId: string,
    input: {
      email?: string;
      username?: string;
      displayName?: string;
      country?: string | null;
      age?: number | null;
      educationStatus?: EducationStatus | null;
      gender?: GenderOption | null;
      quote?: string | null;
      bio?: string | null;
      avatarUrl?: string | null;
      preferences?: Record<string, unknown>;
    },
  ): Promise<UserRecord>;
  updatePasswordAndRevokeTokens(userId: string, passwordHash: string): Promise<void>;
  createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<RefreshTokenRecord>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  rotateRefreshToken(params: {
    oldTokenId: string;
    newToken: {
      userId: string;
      tokenHash: string;
      familyId: string;
      expiresAt: Date;
      userAgent?: string;
      ipAddress?: string;
    };
    revokedAt: Date;
  }): Promise<RefreshTokenRecord>;
  revokeRefreshTokenFamily(familyId: string, revokedAt: Date): Promise<void>;
  createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  consumePasswordResetAndUpdatePassword(params: {
    resetTokenId: string;
    userId: string;
    passwordHash: string;
    usedAt: Date;
  }): Promise<void>;
  findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null>;
  writeAuditLog(input: {
    actorId: string | null;
    actorRole: Role | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string | null;
  }): Promise<void>;
}

export function toAuthUserDto(user: UserRecord): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    avatarUrl: user.avatarUrl,
    country: user.country,
    age: user.age,
    educationStatus: user.educationStatus,
    gender: user.gender,
    quote: user.quote,
    bio: user.bio,
    totalXp: user.totalXp,
    level: user.level,
    preferences: user.preferences ?? {},
    createdAt: user.createdAt.toISOString(),
  };
}

function mapPrismaUser(row: {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  avatarUrl: string | null;
  country: string | null;
  age: number | null;
  educationStatus: string | null;
  gender: string | null;
  quote: string | null;
  bio: string | null;
  preferences: unknown;
  totalXp: number;
  level: number;
  createdAt: Date;
}): UserRecord {
  return {
    ...row,
    educationStatus: (row.educationStatus as EducationStatus | null) ?? null,
    gender: (row.gender as GenderOption | null) ?? null,
    preferences:
      row.preferences && typeof row.preferences === 'object' && !Array.isArray(row.preferences)
        ? (row.preferences as Record<string, unknown>)
        : {},
  };
}

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findUserByEmailOrUsername(emailOrUsername: string): Promise<UserRecord | null> {
    const normalized = emailOrUsername.trim().toLowerCase();
    const row = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: normalized }, { username: normalized }],
      },
    });
    return row ? mapPrismaUser(row) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? mapPrismaUser(row) : null;
  }

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({
      where: { username: username.trim().toLowerCase() },
    });
    return row ? mapPrismaUser(row) : null;
  }

  async listUsernames(): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      select: { username: true },
    });
    return rows.map((r) => r.username);
  }

  async findExistingUsernames(usernames: string[]): Promise<string[]> {
    if (usernames.length === 0) return [];
    const normalized = usernames.map((u) => u.trim().toLowerCase());
    const rows = await this.prisma.user.findMany({
      where: { username: { in: normalized } },
      select: { username: true },
    });
    return rows.map((r) => r.username);
  }

  async findUserStatusById(id: string): Promise<'ACTIVE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | null> {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: { status: true },
    });
    return row?.status ?? null;
  }

  async createUser(input: {
    email: string;
    username: string;
    displayName: string;
    passwordHash: string;
    role: 'STUDENT' | 'INSTRUCTOR';
    status?: 'ACTIVE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  }): Promise<UserRecord> {
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          username: input.username,
          displayName: input.displayName,
          passwordHash: input.passwordHash,
          role: input.role,
          status: input.status ?? 'ACTIVE',
        },
      });
      await tx.userStreak.create({
        data: { userId: user.id, currentStreak: 0, longestStreak: 0 },
      });
      return user;
    });
    return mapPrismaUser(created);
  }

  async updateLastLogin(userId: string, at: Date): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: at } });
  }

  async updateProfile(
    userId: string,
    input: {
      email?: string;
      username?: string;
      displayName?: string;
      country?: string | null;
      age?: number | null;
      educationStatus?: EducationStatus | null;
      gender?: GenderOption | null;
      quote?: string | null;
      bio?: string | null;
      avatarUrl?: string | null;
      preferences?: Record<string, unknown>;
    },
  ): Promise<UserRecord> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.username !== undefined ? { username: input.username } : {}),
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.country !== undefined ? { country: input.country } : {}),
        ...(input.age !== undefined ? { age: input.age } : {}),
        ...(input.educationStatus !== undefined ? { educationStatus: input.educationStatus } : {}),
        ...(input.gender !== undefined ? { gender: input.gender } : {}),
        ...(input.quote !== undefined ? { quote: input.quote } : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        ...(input.preferences !== undefined ? { preferences: input.preferences as object } : {}),
      },
    });
    return mapPrismaUser(updated);
  }

  async updatePasswordAndRevokeTokens(userId: string, passwordHash: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<RefreshTokenRecord> {
    return this.prisma.refreshToken.create({ data: input });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  async rotateRefreshToken(params: {
    oldTokenId: string;
    newToken: {
      userId: string;
      tokenHash: string;
      familyId: string;
      expiresAt: Date;
      userAgent?: string;
      ipAddress?: string;
    };
    revokedAt: Date;
  }): Promise<RefreshTokenRecord> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({ data: params.newToken });
      await tx.refreshToken.update({
        where: { id: params.oldTokenId },
        data: { revokedAt: params.revokedAt, replacedById: created.id },
      });
      return created;
    });
  }

  async revokeRefreshTokenFamily(familyId: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt },
    });
  }

  async createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.passwordResetToken.create({ data: input });
  }

  async findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null> {
    return this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  }

  async consumePasswordResetAndUpdatePassword(params: {
    resetTokenId: string;
    userId: string;
    passwordHash: string;
    usedAt: Date;
  }): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({
        where: { id: params.resetTokenId },
        data: { usedAt: params.usedAt },
      }),
      this.prisma.user.update({
        where: { id: params.userId },
        data: { passwordHash: params.passwordHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: params.userId, revokedAt: null },
        data: { revokedAt: params.usedAt },
      }),
    ]);
  }

  async writeAuditLog(input: {
    actorId: string | null;
    actorRole: Role | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string | null;
  }): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: (input.metadata ?? {}) as object,
        ipAddress: input.ipAddress ?? null,
      },
    });
  }
}
