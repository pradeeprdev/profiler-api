import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { AppScope, AuthenticatedUser, Role } from '../../shared/types';
import {
  achievementSchema,
  certificationSchema,
  educationSchema,
  experienceSchema,
  profileImportApplySchema,
  profileImportExtractSchema,
  skillSchema,
  updatePrivacySchema,
  updateProfileSchema,
} from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ProfileImportService } from './profile-import.service';
import { ProfilesService } from './profiles.service';

@Controller('profiles')
export class ProfilesController {
  constructor(
    private readonly profilesService: ProfilesService,
    private readonly profileImportService: ProfileImportService,
  ) {}

  @Public()
  @Get('u/:username')
  getPublicProfile(@Param('username') username: string) {
    return this.profilesService.getPublicProfileByUsername(username);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Get('me')
  getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.profilesService.getMyProfile(user.id);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Patch('me')
  updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: Record<string, unknown>,
  ) {
    return this.profilesService.updateMyProfile(user.id, body);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Patch('me/privacy')
  updatePrivacy(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updatePrivacySchema)) body: any,
  ) {
    return this.profilesService.updatePrivacy(user.id, body);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Post('me/experiences')
  addExperience(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(experienceSchema)) body: Record<string, unknown>,
  ) {
    return this.profilesService.addExperience(user.id, body);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Post('me/educations')
  addEducation(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(educationSchema)) body: Record<string, unknown>,
  ) {
    return this.profilesService.addEducation(user.id, body);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Post('me/skills')
  addSkill(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(skillSchema)) body: { name: string; proficiency?: number },
  ) {
    return this.profilesService.addSkill(user.id, body);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Post('me/certifications')
  addCertification(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(certificationSchema)) body: Record<string, unknown>,
  ) {
    return this.profilesService.addCertification(user.id, body);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Post('me/achievements')
  addAchievement(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(achievementSchema)) body: Record<string, unknown>,
  ) {
    return this.profilesService.addAchievement(user.id, body);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Post('me/import/extract')
  extractImport(
    @Body(new ZodValidationPipe(profileImportExtractSchema))
    body: {
      sourceType: 'file' | 'text' | 'url';
      text?: string;
      url?: string;
      filename?: string;
      contentType?: string;
      dataBase64?: string;
    },
  ) {
    return this.profileImportService.extractFromInput(body);
  }

  @RequiredAppScope(AppScope.WEB)
  @Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
  @Post('me/import/apply')
  applyImport(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(profileImportApplySchema)) body: any,
  ) {
    return this.profilesService.applyImportedDraft(user.id, body);
  }
}
