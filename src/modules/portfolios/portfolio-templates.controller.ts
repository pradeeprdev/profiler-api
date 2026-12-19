import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  PortfolioCategory as PrismaPortfolioCategory,
  Prisma,
  TemplateStatus as PrismaTemplateStatus,
} from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, PortfolioCategory } from '../../shared/types';

@Controller('portfolio-templates')
export class PortfolioTemplatesController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async listPublishedTemplates(
    @Query('search') search?: string,
    @Query('category') category?: PortfolioCategory,
    @Query('style') styleTag?: string,
    @Query('featured') featured?: string,
  ) {
    const where: Prisma.PortfolioTemplateWhereInput = {
      status: PrismaTemplateStatus.PUBLISHED,
    };

    if (category) {
      where.category = category as unknown as PrismaPortfolioCategory;
    }
    if (styleTag) {
      where.styleTag = { equals: styleTag, mode: 'insensitive' };
    }
    if (featured === 'true') {
      where.isFeatured = true;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { styleTag: { contains: search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.portfolioTemplate.findMany({
      where,
      include: { currentVersion: true },
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'asc' }],
    });
  }

  @Get('favorites/me')
  async listMyFavorites(@CurrentUser() user: AuthenticatedUser) {
    const favs = await this.prisma.userFavoriteTemplate.findMany({
      where: { userId: user.id },
      select: { templateId: true },
    });
    return { templateIds: favs.map((f) => f.templateId) };
  }

  @Post(':id/favorite')
  async toggleFavorite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') templateId: string,
  ) {
    const existing = await this.prisma.userFavoriteTemplate.findUnique({
      where: { userId_templateId: { userId: user.id, templateId } },
    });
    if (existing) {
      await this.prisma.userFavoriteTemplate.delete({
        where: { id: existing.id },
      });
      return { isFavorited: false };
    }

    await this.prisma.userFavoriteTemplate.create({
      data: { userId: user.id, templateId },
    });
    return { isFavorited: true };
  }

  @Public()
  @Get(':slug')
  async getPublishedTemplate(@Param('slug') slug: string) {
    const tpl = await this.prisma.portfolioTemplate.findFirst({
      where: { slug, status: PrismaTemplateStatus.PUBLISHED },
      include: { currentVersion: true },
    });
    if (!tpl) throw new NotFoundException('Template not found');
    return tpl;
  }
}
