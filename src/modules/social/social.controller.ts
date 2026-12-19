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
} from '@nestjs/common';
import { ReportTargetType as PrismaReportTargetType } from '@prisma/client';
import {
  AppScope,
  AuthenticatedUser,
  ReportTargetType,
  Role,
} from '../../shared/types';
import {
  createCommentSchema,
  createPostSchema,
  createReportSchema,
} from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('social')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class SocialController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('feed')
  listFeed() {
    return this.prisma.post.findMany({
      where: { isPublic: true, isRemoved: false },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        author: { select: { id: true, username: true } },
        _count: { select: { likes: true, comments: true, shares: true } },
      },
    });
  }

  @Post('posts')
  createPost(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createPostSchema))
    body: { content: string; isPublic: boolean },
  ) {
    return this.prisma.post.create({
      data: {
        authorId: user.id,
        content: body.content,
        isPublic: body.isPublic,
      },
    });
  }

  @Delete('posts/:id')
  async deletePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId !== user.id) {
      throw new ForbiddenException('Cannot delete another user post');
    }
    await this.prisma.post.delete({ where: { id } });
    return { deleted: true };
  }

  @Post('posts/:id/like')
  async toggleLike(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
  ) {
    const existing = await this.prisma.postLike.findUnique({
      where: { postId_userId: { postId, userId: user.id } },
    });
    if (existing) {
      await this.prisma.postLike.delete({ where: { id: existing.id } });
      return { liked: false };
    }
    await this.prisma.postLike.create({ data: { postId, userId: user.id } });
    return { liked: true };
  }

  @Post('posts/:id/comments')
  addComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
    @Body(new ZodValidationPipe(createCommentSchema))
    body: { content: string },
  ) {
    return this.prisma.postComment.create({
      data: { postId, authorId: user.id, content: body.content },
    });
  }

  @Post('posts/:id/share')
  sharePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
  ) {
    return this.prisma.postShare.create({
      data: { postId, userId: user.id },
    });
  }

  @Get('connections')
  listConnections(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.connection.findMany({
      where: {
        OR: [{ requesterId: user.id }, { addresseeId: user.id }],
      },
      include: {
        requester: { select: { id: true, username: true } },
        addressee: { select: { id: true, username: true } },
      },
    });
  }

  @Post('connections/:targetUserId')
  async connectWithUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('targetUserId') targetUserId: string,
  ) {
    if (targetUserId === user.id) {
      throw new BadRequestException('Cannot connect with yourself');
    }
    return this.prisma.connection.upsert({
      where: {
        requesterId_addresseeId: {
          requesterId: user.id,
          addresseeId: targetUserId,
        },
      },
      update: {},
      create: {
        requesterId: user.id,
        addresseeId: targetUserId,
      },
    });
  }

  @Post('reports/:targetType/:targetId')
  reportContent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('targetType') targetType: string,
    @Param('targetId') targetId: string,
    @Body(new ZodValidationPipe(createReportSchema)) body: { reason: string },
  ) {
    const normalized = targetType.toUpperCase();
    if (
      normalized !== ReportTargetType.POST &&
      normalized !== ReportTargetType.COMMENT
    ) {
      throw new BadRequestException('Invalid report target type');
    }

    return this.prisma.contentReport.create({
      data: {
        reporterId: user.id,
        targetType: normalized as PrismaReportTargetType,
        targetId,
        reason: body.reason,
      },
    });
  }
}
