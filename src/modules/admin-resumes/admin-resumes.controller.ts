import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { AdminPermission, AppScope, AuthenticatedUser, ExportFormat, Role } from '../../shared/types';
import { adminExceptionalAccessSchema } from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Controller('admin/resumes')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminResumesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get('analytics')
  @RequirePermissions(AdminPermission.RESUMES_ANALYTICS_READ)
  async getResumeAnalytics() {
    const [totalResumesCreated, totalResumesDownloaded, exportGroups, templates] =
      await Promise.all([
        this.prisma.resume.count(),
        this.prisma.resumeExport.count(),
        this.prisma.resumeExport.groupBy({
          by: ['format'],
          _count: { _all: true },
        }),
        this.prisma.resumeTemplate.findMany({
          include: {
            _count: { select: { resumes: true, exports: true } },
          },
          orderBy: { sortOrder: 'asc' },
        }),
      ]);

    const exportsByFormat: Record<ExportFormat, number> = {
      [ExportFormat.PDF]: 0,
      [ExportFormat.DOCX]: 0,
    };
    for (const row of exportGroups) {
      exportsByFormat[row.format as ExportFormat] = row._count._all;
    }

    return {
      totalResumesCreated,
      totalResumesDownloaded,
      exportsByFormat,
      popularTemplates: templates.map((t) => ({
        templateId: t.id,
        templateName: t.name,
        resumeCount: t._count.resumes,
        exportCount: t._count.exports,
      })),
    };
  }

  /**
   * Exceptional support read-only inspection: requires explicit permission,
   * documented reason, and records an immutable AuditLog entry.
   * Admins cannot modify or delete users' resumes.
   */
  @Post(':id/support-view')
  @RequirePermissions(AdminPermission.RESUMES_SUPPORT_READ)
  async exceptionalSupportView(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminExceptionalAccessSchema))
    body: { reason: string; ticketRef?: string },
  ) {
    const resume = await this.prisma.resume.findUnique({
      where: { id },
      include: {
        template: true,
        user: { select: { id: true, username: true, email: true } },
      },
    });
    if (!resume) {
      throw new NotFoundException('Resume not found');
    }

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'RESUME_EXCEPTIONAL_SUPPORT_VIEW',
      targetType: 'Resume',
      targetId: id,
      reason: body.reason,
      metadata: { ticketRef: body.ticketRef ?? null, ownerId: resume.userId },
    });

    return { resume, audited: true };
  }
}
