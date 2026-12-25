import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CacheService } from '../../common/cache/cache.service';
import { JobsService } from '../../common/jobs/jobs.service';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../shared/types';
import {
  ChangePasswordInput,
  changePasswordSchema,
  updateSelfAccountSchema,
} from '../../shared/validation';
import { AuditService } from '../audit/audit.service';

@Controller('users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly auditService: AuditService,
    private readonly cache: CacheService,
    private readonly jobs: JobsService,
  ) {}

  @Get('me/dashboard-summary')
  async getDashboardSummary(@CurrentUser() user: AuthenticatedUser) {
    const { value } = await this.cache.getOrSet(
      `dash:summary:${user.id}`,
      45,
      async () => {
        const [profile, portfolios, resumes, activity] = await Promise.all([
          this.prisma.profile.findUnique({
            where: { userId: user.id },
            select: {
              headline: true,
              bio: true,
              location: true,
              website: true,
              visibility: true,
              _count: {
                select: {
                  experiences: true,
                  educations: true,
                  skills: true,
                },
              },
            },
          }),
          this.prisma.portfolio.findMany({
            where: { userId: user.id },
            select: {
              id: true,
              title: true,
              slug: true,
              status: true,
              updatedAt: true,
              template: { select: { name: true, slug: true } },
            },
            orderBy: { updatedAt: 'desc' },
            take: 12,
          }),
          this.prisma.resume.findMany({
            where: { userId: user.id },
            select: {
              id: true,
              title: true,
              exportCount: true,
              updatedAt: true,
              template: { select: { name: true, slug: true } },
            },
            orderBy: { updatedAt: 'desc' },
            take: 12,
          }),
          this.prisma.auditLog.findMany({
            where: {
              OR: [{ actorId: user.id }, { targetId: user.id }],
            },
            select: {
              id: true,
              action: true,
              targetType: true,
              targetId: true,
              createdAt: true,
            },
            take: 6,
            orderBy: { createdAt: 'desc' },
          }),
        ]);

        return {
          profile: profile
            ? {
                headline: profile.headline,
                bio: profile.bio,
                location: profile.location,
                website: profile.website,
                visibility: profile.visibility,
                experiencesCount: profile._count.experiences,
                educationsCount: profile._count.educations,
                skillsCount: profile._count.skills,
              }
            : null,
          portfolios,
          resumes,
          activity,
        };
      },
    );

    return value;
  }

  @Get('me')
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    const record = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: { avatarFile: true, customRole: true },
    });
    if (!record) return null;

    const avatarUrl = record.avatarFile
      ? await this.storage.getSignedDownloadUrl(
          record.avatarFile.objectKey,
          'public',
        )
      : null;

    return {
      id: record.id,
      email: record.email,
      username: record.username,
      fullName: record.fullName,
      phone: record.phone,
      designation: record.designation,
      department: record.department,
      avatarUrl,
      joiningDate: record.joiningDate,
      role: record.role,
      customRoleId: record.customRoleId,
      customRoleName: record.customRole?.name ?? null,
      status: record.status,
      verificationStatus: record.verificationStatus,
      lastLoginAt: record.lastLoginAt,
      createdAt: record.createdAt,
    };
  }

  @Patch('me')
  async updateAccountSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateSelfAccountSchema))
    body: {
      fullName?: string;
      username?: string;
      phone?: string | null;
      designation?: string | null;
      department?: string | null;
    },
  ) {
    if (body.username && body.username !== user.username) {
      const taken = await this.prisma.user.findUnique({
        where: { username: body.username },
      });
      if (taken && taken.id !== user.id) {
        throw new ConflictException('Username is already taken');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: user.id },
        data: {
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.username !== undefined ? { username: body.username } : {}),
          ...(body.phone !== undefined ? { phone: body.phone } : {}),
          ...(body.designation !== undefined
            ? { designation: body.designation }
            : {}),
          ...(body.department !== undefined
            ? { department: body.department }
            : {}),
        },
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          phone: true,
          designation: true,
          department: true,
          status: true,
          verificationStatus: true,
        },
      });

      if (body.fullName !== undefined || body.phone !== undefined) {
        await tx.profile.upsert({
          where: { userId: user.id },
          update: {
            ...(body.fullName !== undefined
              ? { displayName: body.fullName }
              : {}),
            ...(body.phone !== undefined ? { phone: body.phone } : {}),
          },
          create: {
            userId: user.id,
            displayName: body.fullName || user.fullName,
            phone: body.phone ?? null,
          },
        });
      }

      return u;
    });

    await Promise.all([
      this.cache.invalidateUserAuth(user.id),
      this.cache.del(`dash:summary:${user.id}`),
    ]);

    this.jobs.enqueueAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'PROFILE_UPDATED',
      targetType: 'User',
      targetId: user.id,
      metadata: { fields: Object.keys(body) },
    });

    return updated;
  }

  @Post('me/change-password')
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(changePasswordSchema))
    body: ChangePasswordInput,
  ) {
    const record = await this.prisma.user.findUnique({
      where: { id: user.id },
    });
    if (!record) {
      throw new BadRequestException('Account not found');
    }

    const valid = await bcrypt.compare(
      body.currentPassword,
      record.passwordHash,
    );
    if (!valid) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(body.newPassword, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.cache.invalidateUserAuth(user.id);

    this.jobs.enqueueAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'PASSWORD_CHANGED',
      targetType: 'User',
      targetId: user.id,
    });

    return { changed: true };
  }

  @Get('me/activity')
  async getMyActivity(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') pageParam?: string,
    @Query('pageSize') pageSizeParam?: string,
  ) {
    const page = Math.max(1, Number(pageParam || 1));
    const pageSize = Math.min(50, Math.max(1, Number(pageSizeParam || 20)));

    const where = {
      OR: [{ actorId: user.id }, { targetId: user.id }],
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }
}
