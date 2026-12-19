import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import {
  AccountStatus as PrismaAccountStatus,
  ReportStatus as PrismaReportStatus,
  ReportTargetType as PrismaReportTargetType,
} from '@prisma/client';
import {
  AdminPermission,
  AppScope,
  AuthenticatedUser,
  ReportStatus,
  Role,
} from '../../shared/types';
import {
  adminExceptionalAccessSchema,
  adminModerationDecisionSchema,
} from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Controller('admin/social')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminSocialController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get('posts')
  @RequirePermissions(AdminPermission.SOCIAL_READ)
  listPublicPosts() {
    return this.prisma.post.findMany({
      where: { isPublic: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        author: { select: { id: true, username: true, status: true } },
        _count: { select: { likes: true, comments: true, shares: true } },
      },
    });
  }

  @Get('reports')
  @RequirePermissions(AdminPermission.SOCIAL_READ)
  listReports() {
    return this.prisma.contentReport.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        reporter: { select: { id: true, username: true } },
      },
    });
  }

  @Post('reports/:id/decision')
  @RequirePermissions(AdminPermission.SOCIAL_MODERATE)
  async resolveReport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') reportId: string,
    @Body(new ZodValidationPipe(adminModerationDecisionSchema))
    body: {
      status: ReportStatus;
      removeContent: boolean;
      suspendAuthor: boolean;
      reason: string;
    },
  ) {
    const report = await this.prisma.contentReport.findUnique({
      where: { id: reportId },
    });
    if (!report) throw new NotFoundException('Report not found');

    let authorId: string | null = null;
    if (body.removeContent) {
      if (report.targetType === PrismaReportTargetType.POST) {
        const post = await this.prisma.post.update({
          where: { id: report.targetId },
          data: { isRemoved: true, removedAt: new Date() },
        });
        authorId = post.authorId;
      } else if (report.targetType === PrismaReportTargetType.COMMENT) {
        const comment = await this.prisma.postComment.update({
          where: { id: report.targetId },
          data: { isRemoved: true, removedAt: new Date() },
        });
        authorId = comment.authorId;
      }
    }

    if (body.suspendAuthor && authorId) {
      await this.prisma.user.update({
        where: { id: authorId },
        data: {
          status: PrismaAccountStatus.SUSPENDED,
          suspendedAt: new Date(),
          suspensionReason: body.reason,
        },
      });
    }

    const updatedReport = await this.prisma.contentReport.update({
      where: { id: reportId },
      data: {
        status: body.status as unknown as PrismaReportStatus,
        resolvedAt: new Date(),
      },
    });

    await this.prisma.moderationAction.create({
      data: {
        actorId: actor.id,
        targetType: report.targetType,
        targetId: report.targetId,
        action: body.removeContent ? 'CONTENT_REMOVED' : 'REPORT_RESOLVED',
        reason: body.reason,
        metadata: {
          reportId,
          status: body.status,
          suspendAuthor: body.suspendAuthor,
        },
      },
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'SOCIAL_MODERATION_DECISION',
      targetType: report.targetType,
      targetId: report.targetId,
      reason: body.reason,
      metadata: {
        reportId,
        removeContent: body.removeContent,
        suspendAuthor: body.suspendAuthor,
      },
    });

    return updatedReport;
  }

  @Get('moderation-history')
  @RequirePermissions(AdminPermission.SOCIAL_READ)
  getModerationHistory() {
    return this.prisma.moderationAction.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        actor: { select: { id: true, username: true, role: true } },
      },
    });
  }

  /**
   * Private conversations are NOT exposed via general admin browsing.
   * Exceptional access requires explicit MESSAGES_EXCEPTIONAL_READ permission,
   * documented purpose/reason, and audit logging.
   */
  @Post('conversations/:id/exceptional-access')
  @RequirePermissions(AdminPermission.MESSAGES_EXCEPTIONAL_READ)
  async exceptionalConversationAccess(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') conversationId: string,
    @Body(new ZodValidationPipe(adminExceptionalAccessSchema))
    body: { reason: string; ticketRef?: string },
  ) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participants: {
          include: { user: { select: { id: true, username: true } } },
        },
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PRIVATE_CONVERSATION_EXCEPTIONAL_ACCESS',
      targetType: 'Conversation',
      targetId: conversationId,
      reason: body.reason,
      metadata: { ticketRef: body.ticketRef ?? null },
    });

    return { conversation, audited: true };
  }
}
