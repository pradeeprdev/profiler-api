import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { AppScope, AuthenticatedUser, Role } from '../../shared/types';
import { sendMessageSchema } from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('messages')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class MessagingController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('conversations')
  listConversations(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.conversation.findMany({
      where: {
        participants: { some: { userId: user.id } },
      },
      include: {
        participants: {
          include: { user: { select: { id: true, username: true } } },
        },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  @Get('conversations/:id')
  async getConversationMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id },
      include: { participants: true },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');

    const isParticipant = conversation.participants.some(
      (p) => p.userId === user.id,
    );
    if (!isParticipant) {
      throw new ForbiddenException('Access denied to private conversation');
    }

    return this.prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
    });
  }

  @Post('send')
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(sendMessageSchema))
    body: { recipientId: string; body: string },
  ) {
    if (body.recipientId === user.id) {
      throw new BadRequestException('Cannot message yourself');
    }

    const existing = await this.prisma.conversation.findFirst({
      where: {
        AND: [
          { participants: { some: { userId: user.id } } },
          { participants: { some: { userId: body.recipientId } } },
        ],
      },
    });

    const conversation =
      existing ??
      (await this.prisma.conversation.create({
        data: {
          participants: {
            create: [{ userId: user.id }, { userId: body.recipientId }],
          },
        },
      }));

    return this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: user.id,
        body: body.body,
      },
    });
  }
}
