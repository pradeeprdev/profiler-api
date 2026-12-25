import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ExportFormat as PrismaExportFormat, Prisma } from '@prisma/client';
import { AppScope, AuthenticatedUser, ExportFormat, Role } from '../../shared/types';
import {
  createResumeSchema,
  exportResumeSchema,
  updateResumeSchema,
} from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CacheService } from '../../common/cache/cache.service';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('resumes')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class ResumesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly cache: CacheService,
  ) {}

  @Get('templates')
  listTemplates() {
    return this.prisma.resumeTemplate.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  @Get()
  listMyResumes(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.resume.findMany({
      where: { userId: user.id },
      include: { template: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  @Post()
  async createResume(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createResumeSchema))
    body: {
      title: string;
      templateId: string;
      content: Record<string, unknown>;
      customization: Record<string, unknown>;
    },
  ) {
    const created = await this.prisma.resume.create({
      data: {
        userId: user.id,
        templateId: body.templateId,
        title: body.title,
        contentJson: body.content as Prisma.InputJsonValue,
        customizationJson: body.customization as Prisma.InputJsonValue,
      },
    });
    await this.cache.del(`dash:summary:${user.id}`);
    return created;
  }

  @Patch(':id')
  async updateResume(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateResumeSchema))
    body: {
      title?: string;
      templateId?: string;
      content?: Record<string, unknown>;
      customization?: Record<string, unknown>;
      isPrimary?: boolean;
    },
  ) {
    const existing = await this.prisma.resume.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Resume not found');
    if (existing.userId !== user.id) {
      throw new ForbiddenException('Cannot modify another user resume');
    }

    return this.prisma.resume.update({
      where: { id },
      data: {
        title: body.title,
        templateId: body.templateId,
        contentJson: body.content as Prisma.InputJsonValue | undefined,
        customizationJson: body.customization as Prisma.InputJsonValue | undefined,
        isPrimary: body.isPrimary,
      },
    });
  }

  @Delete(':id')
  async deleteResume(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const existing = await this.prisma.resume.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Resume not found');
    if (existing.userId !== user.id) {
      throw new ForbiddenException('Cannot delete another user resume');
    }
    await this.prisma.resume.delete({ where: { id } });
    await this.cache.del(`dash:summary:${user.id}`);
    return { deleted: true };
  }

  @Post(':id/export')
  async exportResume(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(exportResumeSchema))
    body: { format: ExportFormat },
  ) {
    const existing = await this.prisma.resume.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Resume not found');
    if (existing.userId !== user.id) {
      throw new ForbiddenException('Cannot export another user resume');
    }

    const key = `resumes/${user.id}/${existing.id}-${Date.now()}.${body.format.toLowerCase()}`;
    await this.storage.uploadBuffer(
      key,
      Buffer.from(JSON.stringify(existing.contentJson)),
      body.format === ExportFormat.PDF
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );

    const [exportRecord] = await this.prisma.$transaction([
      this.prisma.resumeExport.create({
        data: {
          resumeId: existing.id,
          userId: user.id,
          templateId: existing.templateId,
          format: body.format as unknown as PrismaExportFormat,
          fileKey: key,
        },
      }),
      this.prisma.resume.update({
        where: { id: existing.id },
        data: { exportCount: { increment: 1 } },
      }),
    ]);

    const downloadUrl = await this.storage.getSignedDownloadUrl(key);
    return { exportRecord, downloadUrl };
  }
}
