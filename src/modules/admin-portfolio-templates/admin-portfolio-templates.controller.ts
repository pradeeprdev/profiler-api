import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  PortfolioCategory as PrismaPortfolioCategory,
  PortfolioSectionType as PrismaPortfolioSectionType,
  Prisma,
  TemplateStatus as PrismaTemplateStatus,
} from '@prisma/client';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireModulePermissions } from '../../common/decorators/module-permissions.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AdminPermission,
  AppScope,
  AuthenticatedUser,
  PermissionAction,
  PermissionModule,
  PortfolioCategory,
  Role,
  TemplateStatus,
} from '../../shared/types';
import {
  createPortfolioTemplateSchema,
  updatePortfolioTemplateSchema,
} from '../../shared/validation';
import { AuditService } from '../audit/audit.service';

@Controller('admin/portfolio-templates')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminPortfolioTemplatesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_READ)
  @RequireModulePermissions({
    module: PermissionModule.PORTFOLIO_TEMPLATES,
    action: PermissionAction.READ,
  })
  async listTemplates(
    @Query('category') category?: PortfolioCategory,
    @Query('status') status?: TemplateStatus,
    @Query('search') search?: string,
  ) {
    const where: Prisma.PortfolioTemplateWhereInput = {};
    if (category) where.category = category as unknown as PrismaPortfolioCategory;
    if (status) where.status = status as unknown as PrismaTemplateStatus;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { styleTag: { contains: search, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.portfolioTemplate.findMany({
      where,
      include: {
        currentVersion: true,
        _count: { select: { portfolios: true, versions: true } },
      },
      orderBy: [{ isFeatured: 'desc' }, { updatedAt: 'desc' }],
    });

    return items.map((t) => ({
      ...t,
      usageCount: t._count.portfolios,
      versionCount: t._count.versions,
    }));
  }

  @Get(':id')
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_READ)
  @RequireModulePermissions({
    module: PermissionModule.PORTFOLIO_TEMPLATES,
    action: PermissionAction.READ,
  })
  async getTemplate(@Param('id') id: string) {
    const template = await this.prisma.portfolioTemplate.findUnique({
      where: { id },
      include: {
        currentVersion: true,
        versions: { orderBy: { version: 'desc' } },
        _count: { select: { portfolios: true } },
      },
    });
    if (!template) throw new NotFoundException('Template not found');
    return { ...template, usageCount: template._count.portfolios };
  }

  @Post()
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_MANAGE)
  @RequireModulePermissions({
    module: PermissionModule.PORTFOLIO_TEMPLATES,
    action: PermissionAction.CREATE,
  })
  async createTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createPortfolioTemplateSchema)) body: any,
  ) {
    const existing = await this.prisma.portfolioTemplate.findUnique({
      where: { slug: body.slug },
    });
    if (existing) {
      throw new ConflictException('Template slug already exists');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const template = await tx.portfolioTemplate.create({
        data: {
          name: body.name,
          slug: body.slug,
          description: body.description,
          category: body.category as PrismaPortfolioCategory,
          styleTag: body.styleTag,
          status: PrismaTemplateStatus.DRAFT,
          isFeatured: Boolean(body.isFeatured),
          previewImageUrl: body.previewImageUrl ?? null,
          desktopPreviewUrl: body.desktopPreviewUrl ?? null,
          mobilePreviewUrl: body.mobilePreviewUrl ?? null,
          createdById: actor.id,
        },
      });

      const version = await tx.portfolioTemplateVersion.create({
        data: {
          templateId: template.id,
          version: 1,
          layoutKey: body.layoutKey,
          themeConfigJson: body.themeConfig as Prisma.InputJsonValue,
          layoutConfigJson: {
            sections: body.sections,
            heroVariant: body.heroVariant,
            projectsLayout: body.projectsLayout,
          } as Prisma.InputJsonValue,
          supportedSections: body.sections.map(
            (s: { type: string }) => s.type as PrismaPortfolioSectionType,
          ),
          responsiveConfigJson: body.responsiveConfig as Prisma.InputJsonValue,
          customizationOptionsJson:
            body.customizationOptions as Prisma.InputJsonValue,
          changelog: body.changelog || 'Initial version v1',
        },
      });

      return tx.portfolioTemplate.update({
        where: { id: template.id },
        data: { currentVersionId: version.id },
        include: { currentVersion: true, versions: true },
      });
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PORTFOLIO_TEMPLATE_CREATED',
      targetType: 'PortfolioTemplate',
      targetId: created.id,
      metadata: { slug: body.slug, layoutKey: body.layoutKey },
    });

    return created;
  }

  @Patch(':id')
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_MANAGE)
  @RequireModulePermissions({
    module: PermissionModule.PORTFOLIO_TEMPLATES,
    action: PermissionAction.UPDATE,
  })
  async updateTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updatePortfolioTemplateSchema)) body: any,
  ) {
    const existing = await this.prisma.portfolioTemplate.findUnique({
      where: { id },
      include: {
        currentVersion: true,
        versions: { orderBy: { version: 'desc' }, take: 1 },
      },
    });
    if (!existing || !existing.currentVersion) {
      throw new NotFoundException('Template not found');
    }

    if (body.slug && body.slug !== existing.slug) {
      const slugTaken = await this.prisma.portfolioTemplate.findUnique({
        where: { slug: body.slug },
      });
      if (slugTaken) throw new ConflictException('Template slug already exists');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let nextCurrentVersionId = existing.currentVersionId;

      const hasVersionConfigChanges =
        body.layoutKey !== undefined ||
        body.themeConfig !== undefined ||
        body.sections !== undefined ||
        body.heroVariant !== undefined ||
        body.projectsLayout !== undefined ||
        body.responsiveConfig !== undefined ||
        body.customizationOptions !== undefined;

      if (hasVersionConfigChanges) {
        const cur = existing.currentVersion!;
        const curLayout = cur.layoutConfigJson as Record<string, unknown>;
        const nextSections = body.sections ?? curLayout.sections;
        const nextLayoutConfig = {
          sections: nextSections,
          heroVariant: body.heroVariant ?? curLayout.heroVariant,
          projectsLayout: body.projectsLayout ?? curLayout.projectsLayout,
        };

        if (body.createNewVersion) {
          const latestVersionNum = existing.versions[0]?.version ?? 1;
          const newVersion = await tx.portfolioTemplateVersion.create({
            data: {
              templateId: id,
              version: latestVersionNum + 1,
              layoutKey: body.layoutKey ?? cur.layoutKey,
              themeConfigJson: (body.themeConfig ??
                cur.themeConfigJson) as Prisma.InputJsonValue,
              layoutConfigJson: nextLayoutConfig as Prisma.InputJsonValue,
              supportedSections: nextSections.map(
                (s: { type: string }) => s.type as PrismaPortfolioSectionType,
              ),
              responsiveConfigJson: (body.responsiveConfig ??
                cur.responsiveConfigJson) as Prisma.InputJsonValue,
              customizationOptionsJson: (body.customizationOptions ??
                cur.customizationOptionsJson) as Prisma.InputJsonValue,
              changelog:
                body.changelog || `Template update v${latestVersionNum + 1}`,
            },
          });
          nextCurrentVersionId = newVersion.id;
        } else {
          await tx.portfolioTemplateVersion.update({
            where: { id: cur.id },
            data: {
              ...(body.layoutKey !== undefined
                ? { layoutKey: body.layoutKey }
                : {}),
              ...(body.themeConfig !== undefined
                ? { themeConfigJson: body.themeConfig as Prisma.InputJsonValue }
                : {}),
              layoutConfigJson: nextLayoutConfig as Prisma.InputJsonValue,
              supportedSections: nextSections.map(
                (s: { type: string }) => s.type as PrismaPortfolioSectionType,
              ),
              ...(body.responsiveConfig !== undefined
                ? {
                    responsiveConfigJson:
                      body.responsiveConfig as Prisma.InputJsonValue,
                  }
                : {}),
              ...(body.customizationOptions !== undefined
                ? {
                    customizationOptionsJson:
                      body.customizationOptions as Prisma.InputJsonValue,
                  }
                : {}),
            },
          });
        }
      }

      return tx.portfolioTemplate.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.slug !== undefined ? { slug: body.slug } : {}),
          ...(body.description !== undefined
            ? { description: body.description }
            : {}),
          ...(body.category !== undefined
            ? { category: body.category as PrismaPortfolioCategory }
            : {}),
          ...(body.styleTag !== undefined ? { styleTag: body.styleTag } : {}),
          ...(body.isFeatured !== undefined
            ? { isFeatured: body.isFeatured }
            : {}),
          ...(body.previewImageUrl !== undefined
            ? { previewImageUrl: body.previewImageUrl }
            : {}),
          ...(body.desktopPreviewUrl !== undefined
            ? { desktopPreviewUrl: body.desktopPreviewUrl }
            : {}),
          ...(body.mobilePreviewUrl !== undefined
            ? { mobilePreviewUrl: body.mobilePreviewUrl }
            : {}),
          currentVersionId: nextCurrentVersionId,
        },
        include: {
          currentVersion: true,
          versions: { orderBy: { version: 'desc' } },
        },
      });
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PORTFOLIO_TEMPLATE_UPDATED',
      targetType: 'PortfolioTemplate',
      targetId: id,
      metadata: { createNewVersion: Boolean(body.createNewVersion) },
    });

    return updated;
  }

  @Post(':id/duplicate')
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_MANAGE)
  @RequireModulePermissions({
    module: PermissionModule.PORTFOLIO_TEMPLATES,
    action: PermissionAction.CREATE,
  })
  async duplicateTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const source = await this.prisma.portfolioTemplate.findUnique({
      where: { id },
      include: { currentVersion: true },
    });
    if (!source || !source.currentVersion) {
      throw new NotFoundException('Template not found');
    }

    const suffix = Date.now().toString(36);
    const copySlug = `${source.slug}-copy-${suffix}`.slice(0, 78);

    const duplicated = await this.prisma.$transaction(async (tx) => {
      const tpl = await tx.portfolioTemplate.create({
        data: {
          name: `${source.name} (Copy)`,
          slug: copySlug,
          description: source.description,
          category: source.category,
          styleTag: source.styleTag,
          status: PrismaTemplateStatus.DRAFT,
          isFeatured: false,
          previewImageUrl: source.previewImageUrl,
          desktopPreviewUrl: source.desktopPreviewUrl,
          mobilePreviewUrl: source.mobilePreviewUrl,
          createdById: actor.id,
        },
      });

      const v = source.currentVersion!;
      const version = await tx.portfolioTemplateVersion.create({
        data: {
          templateId: tpl.id,
          version: 1,
          layoutKey: v.layoutKey,
          themeConfigJson: v.themeConfigJson as Prisma.InputJsonValue,
          layoutConfigJson: v.layoutConfigJson as Prisma.InputJsonValue,
          supportedSections: v.supportedSections,
          responsiveConfigJson: v.responsiveConfigJson as Prisma.InputJsonValue,
          customizationOptionsJson:
            v.customizationOptionsJson as Prisma.InputJsonValue,
          changelog: `Duplicated from ${source.slug}`,
        },
      });

      return tx.portfolioTemplate.update({
        where: { id: tpl.id },
        data: { currentVersionId: version.id },
        include: { currentVersion: true },
      });
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PORTFOLIO_TEMPLATE_DUPLICATED',
      targetType: 'PortfolioTemplate',
      targetId: duplicated.id,
      metadata: { sourceId: id },
    });

    return duplicated;
  }

  @Post(':id/publish')
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_MANAGE)
  async publishTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.changeStatus(actor, id, PrismaTemplateStatus.PUBLISHED);
  }

  @Post(':id/unpublish')
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_MANAGE)
  async unpublishTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.changeStatus(actor, id, PrismaTemplateStatus.DRAFT);
  }

  @Post(':id/archive')
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_MANAGE)
  async archiveTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.changeStatus(actor, id, PrismaTemplateStatus.ARCHIVED);
  }

  @Post(':id/feature')
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_MANAGE)
  async toggleFeature(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { isFeatured: boolean },
  ) {
    const updated = await this.prisma.portfolioTemplate.update({
      where: { id },
      data: { isFeatured: Boolean(body.isFeatured) },
    });
    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PORTFOLIO_TEMPLATE_FEATURED',
      targetType: 'PortfolioTemplate',
      targetId: id,
      metadata: { isFeatured: Boolean(body.isFeatured) },
    });
    return updated;
  }

  @Delete(':id')
  @RequirePermissions(AdminPermission.PORTFOLIO_TEMPLATES_MANAGE)
  @RequireModulePermissions({
    module: PermissionModule.PORTFOLIO_TEMPLATES,
    action: PermissionAction.DELETE,
  })
  async deleteTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const count = await this.prisma.portfolio.count({
      where: { templateId: id },
    });
    if (count > 0) {
      throw new BadRequestException(
        'Cannot delete a template currently used by user portfolios; archive it instead.',
      );
    }

    await this.prisma.portfolioTemplate.delete({ where: { id } });
    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PORTFOLIO_TEMPLATE_DELETED',
      targetType: 'PortfolioTemplate',
      targetId: id,
    });
    return { deleted: true };
  }

  private async changeStatus(
    actor: AuthenticatedUser,
    id: string,
    status: PrismaTemplateStatus,
  ) {
    const updated = await this.prisma.portfolioTemplate.update({
      where: { id },
      data: { status },
      include: { currentVersion: true },
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: `PORTFOLIO_TEMPLATE_${status}`,
      targetType: 'PortfolioTemplate',
      targetId: id,
    });

    return updated;
  }
}
