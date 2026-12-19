import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AdminPermission, AppScope, AuthenticatedUser, Role } from '../../shared/types';
import {
  updatePlatformSettingSchema,
  upsertResumeTemplateSchema,
} from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Controller('admin/settings')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminSettingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @RequirePermissions(AdminPermission.SETTINGS_READ)
  listSettings() {
    return this.prisma.platformSetting.findMany({ orderBy: { key: 'asc' } });
  }

  @Put(':key')
  @RequirePermissions(AdminPermission.SETTINGS_MANAGE)
  async upsertSetting(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('key') key: string,
    @Body(new ZodValidationPipe(updatePlatformSettingSchema))
    body: { value: unknown; description?: string; reason: string },
  ) {
    const updated = await this.prisma.platformSetting.upsert({
      where: { key },
      update: {
        valueJson: body.value as Prisma.InputJsonValue,
        description: body.description,
        updatedById: actor.id,
      },
      create: {
        key,
        valueJson: body.value as Prisma.InputJsonValue,
        description: body.description,
        updatedById: actor.id,
      },
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PLATFORM_SETTING_UPDATE',
      targetType: 'PlatformSetting',
      targetId: key,
      reason: body.reason,
      metadata: { value: body.value },
    });

    return updated;
  }

  @Get('templates')
  @RequirePermissions(AdminPermission.SETTINGS_READ)
  listTemplates() {
    return this.prisma.resumeTemplate.findMany({
      orderBy: { sortOrder: 'asc' },
    });
  }

  @Post('templates')
  @RequirePermissions(AdminPermission.SETTINGS_MANAGE)
  async createTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(upsertResumeTemplateSchema))
    body: {
      slug: string;
      name: string;
      description?: string;
      category: string;
      isActive: boolean;
      sortOrder: number;
    },
  ) {
    const template = await this.prisma.resumeTemplate.create({ data: body });
    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'RESUME_TEMPLATE_CREATE',
      targetType: 'ResumeTemplate',
      targetId: template.id,
      metadata: { slug: body.slug },
    });
    return template;
  }

  @Patch('templates/:id')
  @RequirePermissions(AdminPermission.SETTINGS_MANAGE)
  async updateTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { isActive?: boolean; name?: string; sortOrder?: number },
  ) {
    const template = await this.prisma.resumeTemplate.update({
      where: { id },
      data: body,
    });
    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'RESUME_TEMPLATE_UPDATE',
      targetType: 'ResumeTemplate',
      targetId: id,
      metadata: body,
    });
    return template;
  }
}
