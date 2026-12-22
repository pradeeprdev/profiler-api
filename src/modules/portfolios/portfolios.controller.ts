import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../shared/types';
import {
  createPortfolioSchema,
  partialTemplateThemeSchema,
  profileImportApplySchema,
  updatePortfolioSchema,
  updatePortfolioSectionsSchema,
  upsertPortfolioCertificationSchema,
  upsertPortfolioEducationSchema,
  upsertPortfolioExperienceSchema,
  upsertPortfolioProjectSchema,
  upsertPortfolioPublicationSchema,
  upsertPortfolioSkillSchema,
} from '../../shared/validation';
import { PortfoliosService } from './portfolios.service';

@Controller('portfolios')
export class PortfoliosController {
  constructor(private readonly portfoliosService: PortfoliosService) {}

  @Public()
  @Get('public/:slug')
  getPublic(@Param('slug') slug: string) {
    return this.portfoliosService.getPublicPortfolioBySlug(slug);
  }

  @Get('me')
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.portfoliosService.listMyPortfolios(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createPortfolioSchema))
    body: { templateId: string; title?: string; slug?: string },
  ) {
    return this.portfoliosService.createPortfolio(user, body);
  }

  @Get(':id')
  getOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.portfoliosService.getPortfolioForOwner(id, user.id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updatePortfolioSchema))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.updatePortfolio(id, user.id, body);
  }

  @Patch(':id/theme')
  updateTheme(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(partialTemplateThemeSchema))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.updateTheme(id, user.id, body);
  }

  @Put(':id/sections')
  updateSections(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updatePortfolioSectionsSchema))
    body: { sections: any[] },
  ) {
    return this.portfoliosService.updateSections(id, user.id, body.sections);
  }

  @Post(':id/publish')
  publish(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.portfoliosService.publish(id, user);
  }

  @Post(':id/unpublish')
  unpublish(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.portfoliosService.unpublish(id, user);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.portfoliosService.deletePortfolio(id, user);
  }

  // Projects
  @Post(':id/projects')
  addProject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(upsertPortfolioProjectSchema))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.createSubItem('portfolioProject', id, user.id, body);
  }

  @Patch(':id/projects/:itemId')
  updateProject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(upsertPortfolioProjectSchema.partial()))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.updateSubItem(
      'portfolioProject',
      id,
      itemId,
      user.id,
      body,
    );
  }

  @Delete(':id/projects/:itemId')
  deleteProject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.portfoliosService.deleteSubItem(
      'portfolioProject',
      id,
      itemId,
      user.id,
    );
  }

  // Experiences
  @Post(':id/experiences')
  addExperience(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(upsertPortfolioExperienceSchema))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.createSubItem(
      'portfolioExperience',
      id,
      user.id,
      body,
    );
  }

  @Patch(':id/experiences/:itemId')
  updateExperience(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(upsertPortfolioExperienceSchema.partial()))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.updateSubItem(
      'portfolioExperience',
      id,
      itemId,
      user.id,
      body,
    );
  }

  @Delete(':id/experiences/:itemId')
  deleteExperience(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.portfoliosService.deleteSubItem(
      'portfolioExperience',
      id,
      itemId,
      user.id,
    );
  }

  // Educations
  @Post(':id/educations')
  addEducation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(upsertPortfolioEducationSchema))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.createSubItem(
      'portfolioEducation',
      id,
      user.id,
      body,
    );
  }

  @Patch(':id/educations/:itemId')
  updateEducation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(upsertPortfolioEducationSchema.partial()))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.updateSubItem(
      'portfolioEducation',
      id,
      itemId,
      user.id,
      body,
    );
  }

  @Delete(':id/educations/:itemId')
  deleteEducation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.portfoliosService.deleteSubItem(
      'portfolioEducation',
      id,
      itemId,
      user.id,
    );
  }

  // Skills
  @Post(':id/skills')
  addSkill(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(upsertPortfolioSkillSchema))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.createSubItem('portfolioSkill', id, user.id, body);
  }

  @Delete(':id/skills/:itemId')
  deleteSkill(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.portfoliosService.deleteSubItem(
      'portfolioSkill',
      id,
      itemId,
      user.id,
    );
  }

  // Certifications
  @Post(':id/certifications')
  addCertification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(upsertPortfolioCertificationSchema))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.createSubItem(
      'portfolioCertification',
      id,
      user.id,
      body,
    );
  }

  @Delete(':id/certifications/:itemId')
  deleteCertification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.portfoliosService.deleteSubItem(
      'portfolioCertification',
      id,
      itemId,
      user.id,
    );
  }

  // Publications
  @Post(':id/publications')
  addPublication(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(upsertPortfolioPublicationSchema))
    body: Record<string, unknown>,
  ) {
    return this.portfoliosService.createSubItem(
      'portfolioPublication',
      id,
      user.id,
      body,
    );
  }

  @Delete(':id/publications/:itemId')
  deletePublication(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.portfoliosService.deleteSubItem(
      'portfolioPublication',
      id,
      itemId,
      user.id,
    );
  }

  @Post(':id/import')
  importIntoPortfolio(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(profileImportApplySchema)) body: any,
  ) {
    return this.portfoliosService.applyImportedDraftToPortfolio(
      id,
      user.id,
      body,
    );
  }
}
