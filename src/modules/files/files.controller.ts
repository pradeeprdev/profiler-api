import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { FilePurpose as PrismaFilePurpose } from '@prisma/client';
import { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser, isAdminRole } from '../../shared/types';
import {
  ALLOWED_AVATAR_MIME_TYPES,
  confirmAvatarSchema,
  MAX_AVATAR_SIZE_BYTES,
  presignAvatarSchema,
} from '../../shared/validation';
import * as crypto from 'node:crypto';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CacheService } from '../../common/cache/cache.service';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const directAvatarUploadSchema = z
  .object({
    filename: z.string().trim().min(1).max(180),
    contentType: z.enum(ALLOWED_AVATAR_MIME_TYPES),
    dataBase64: z.string().min(10),
  })
  .strict();

const portfolioAssetUploadSchema = z
  .object({
    filename: z.string().trim().min(1).max(180),
    contentType: z.enum([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/avif',
      'application/pdf',
    ]),
    purpose: z.enum(['PORTFOLIO_MEDIA', 'TEMPLATE_PREVIEW']).default('PORTFOLIO_MEDIA'),
    dataBase64: z.string().min(10),
  })
  .strict();

@Controller('files')
export class FilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly auditService: AuditService,
    private readonly cache: CacheService,
  ) {}

  @Post('avatar/presign')
  async presignAvatarUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(presignAvatarSchema))
    body: { filename: string; contentType: string; sizeBytes: number },
  ) {
    const ext = body.contentType.split('/')[1] || 'png';
    const objectKey = `avatars/${user.id}/${crypto.randomUUID()}.${ext}`;

    const { uploadUrl, bucket } = await this.storage.getSignedUploadUrl(
      objectKey,
      body.contentType,
      'public',
    );

    const fileRecord = await this.prisma.fileObject.create({
      data: {
        ownerId: user.id,
        bucket,
        objectKey,
        originalFilename: body.filename,
        contentType: body.contentType,
        sizeBytes: body.sizeBytes,
        purpose: PrismaFilePurpose.AVATAR,
        isOrphaned: true,
      },
    });

    return {
      fileId: fileRecord.id,
      uploadUrl,
      objectKey,
    };
  }

  @Post('avatar/confirm')
  async confirmAvatarUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(confirmAvatarSchema))
    body: { fileId: string },
  ) {
    const file = await this.prisma.fileObject.findUnique({
      where: { id: body.fileId },
    });
    if (!file) throw new NotFoundException('File metadata not found');
    if (file.ownerId !== user.id) {
      throw new ForbiddenException('Cannot assign another user file');
    }

    await this.replaceUserAvatar(user, file.id);
    const avatarUrl = await this.storage.getSignedDownloadUrl(
      file.objectKey,
      'public',
    );

    return { fileId: file.id, avatarUrl };
  }

  @Post('avatar/upload')
  async uploadAvatarDirect(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(directAvatarUploadSchema))
    body: { filename: string; contentType: string; dataBase64: string },
  ) {
    const cleanBase64 = body.dataBase64.includes(',')
      ? body.dataBase64.split(',')[1]
      : body.dataBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_AVATAR_SIZE_BYTES) {
      throw new BadRequestException(
        'Avatar image must be between 1 byte and 5 MB',
      );
    }

    const ext = body.contentType.split('/')[1] || 'png';
    const objectKey = `avatars/${user.id}/${crypto.randomUUID()}.${ext}`;
    const uploaded = await this.storage.uploadBuffer(
      objectKey,
      buffer,
      body.contentType,
      'public',
    );

    const file = await this.prisma.fileObject.create({
      data: {
        ownerId: user.id,
        bucket: uploaded.bucket,
        objectKey,
        originalFilename: body.filename,
        contentType: body.contentType,
        sizeBytes: buffer.length,
        purpose: PrismaFilePurpose.AVATAR,
        isOrphaned: false,
      },
    });

    await this.replaceUserAvatar(user, file.id);
    const avatarUrl = await this.storage.getSignedDownloadUrl(
      file.objectKey,
      'public',
    );

    return { fileId: file.id, avatarUrl };
  }

  @Delete('avatar')
  async removeAvatar(@CurrentUser() user: AuthenticatedUser) {
    const current = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: { avatarFile: true },
    });
    if (current?.avatarFile) {
      await this.storage
        .deleteObject(current.avatarFile.objectKey, 'public')
        .catch(() => undefined);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { avatarFileId: null },
      });
      await this.prisma.fileObject.delete({
        where: { id: current.avatarFile.id },
      });
      await Promise.all([
        this.cache.invalidateUserAuth(user.id),
        this.cache.del(`dash:summary:${user.id}`),
      ]);
      await this.auditService.record({
        actorId: user.id,
        actorRole: user.role,
        action: 'AVATAR_REMOVED',
        targetType: 'User',
        targetId: user.id,
      });
    }
    return { removed: true };
  }

  @Post('portfolio/upload')
  async uploadPortfolioAsset(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(portfolioAssetUploadSchema))
    body: {
      filename: string;
      contentType:
        | 'image/jpeg'
        | 'image/png'
        | 'image/webp'
        | 'image/avif'
        | 'application/pdf';
      purpose: 'PORTFOLIO_MEDIA' | 'TEMPLATE_PREVIEW';
      dataBase64: string;
    },
  ) {
    if (body.purpose === 'TEMPLATE_PREVIEW' && !isAdminRole(user.role)) {
      throw new ForbiddenException(
        'Only administrators may upload template preview assets',
      );
    }

    const cleanBase64 = body.dataBase64.includes(',')
      ? body.dataBase64.split(',')[1]
      : body.dataBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    const maxBytes =
      body.contentType === 'application/pdf'
        ? 10 * 1024 * 1024
        : 8 * 1024 * 1024;

    if (buffer.length === 0 || buffer.length > maxBytes) {
      throw new BadRequestException(
        body.contentType === 'application/pdf'
          ? 'PDF must be <= 10 MB'
          : 'Image must be <= 8 MB',
      );
    }

    const ext = body.contentType.split('/')[1] || 'bin';
    const prefix =
      body.purpose === 'TEMPLATE_PREVIEW'
        ? `templates/${user.id}`
        : `portfolios/${user.id}`;
    const objectKey = `${prefix}/${crypto.randomUUID()}.${ext}`;

    const uploaded = await this.storage.uploadBuffer(
      objectKey,
      buffer,
      body.contentType,
      'public',
    );

    const file = await this.prisma.fileObject.create({
      data: {
        ownerId: user.id,
        bucket: uploaded.bucket,
        objectKey,
        originalFilename: body.filename,
        contentType: body.contentType,
        sizeBytes: buffer.length,
        purpose: body.purpose as PrismaFilePurpose,
        isOrphaned: false,
      },
    });

    await this.auditService.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'PORTFOLIO_ASSET_UPLOADED',
      targetType: 'FileObject',
      targetId: file.id,
      metadata: { purpose: body.purpose, contentType: body.contentType },
    });

    const apiPort = process.env.API_PORT || 4000;
    const publicBase =
      process.env.API_PUBLIC_URL || `http://localhost:${apiPort}`;

    return {
      fileId: file.id,
      objectKey,
      url: `${publicBase}/api/v1/files/public/${file.id}`,
      contentType: file.contentType,
      sizeBytes: file.sizeBytes,
    };
  }

  @Public()
  @Get('public/:id')
  async servePublicFile(@Param('id') id: string, @Res() res: Response) {
    const file = await this.prisma.fileObject.findUnique({ where: { id } });
    if (
      !file ||
      (file.purpose !== PrismaFilePurpose.PORTFOLIO_MEDIA &&
        file.purpose !== PrismaFilePurpose.TEMPLATE_PREVIEW &&
        file.purpose !== PrismaFilePurpose.AVATAR)
    ) {
      throw new NotFoundException('Public file not found');
    }

    const signedUrl = await this.storage.getSignedDownloadUrl(
      file.objectKey,
      'public',
      3600,
    );
    if (signedUrl.startsWith('stub://')) {
      return res.status(200).json({ stubUrl: signedUrl });
    }
    return res.redirect(302, signedUrl);
  }

  @Get(':id/url')
  async getFileDownloadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const file = await this.prisma.fileObject.findUnique({ where: { id } });
    if (!file) throw new NotFoundException('File not found');

    const isOwner = file.ownerId === user.id;
    const isPublicAvatar = file.purpose === PrismaFilePurpose.AVATAR;
    if (!isOwner && !isPublicAvatar && !isAdminRole(user.role)) {
      throw new ForbiddenException('Access denied to private file');
    }

    const visibility =
      file.purpose === PrismaFilePurpose.AVATAR ? 'public' : 'private';
    const url = await this.storage.getSignedDownloadUrl(
      file.objectKey,
      visibility,
    );
    return { url, contentType: file.contentType, sizeBytes: file.sizeBytes };
  }

  private async replaceUserAvatar(
    user: AuthenticatedUser,
    newFileId: string,
  ): Promise<void> {
    const existingUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: { avatarFile: true },
    });

    await this.prisma.$transaction([
      this.prisma.fileObject.update({
        where: { id: newFileId },
        data: { isOrphaned: false },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { avatarFileId: newFileId },
      }),
    ]);

    if (existingUser?.avatarFile && existingUser.avatarFile.id !== newFileId) {
      await this.storage
        .deleteObject(existingUser.avatarFile.objectKey, 'public')
        .catch(() => undefined);
      await this.prisma.fileObject
        .delete({ where: { id: existingUser.avatarFile.id } })
        .catch(() => undefined);
    }

    await Promise.all([
      this.cache.invalidateUserAuth(user.id),
      this.cache.del(`dash:summary:${user.id}`),
    ]);

    await this.auditService.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'AVATAR_UPDATED',
      targetType: 'User',
      targetId: user.id,
      metadata: { fileId: newFileId },
    });
  }
}
