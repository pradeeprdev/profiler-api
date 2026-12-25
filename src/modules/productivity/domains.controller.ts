import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AppScope, AuthenticatedUser, Role } from '../../shared/types';
import { createDomainSchema, updateDomainSchema } from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DomainsService } from './domains.service';

@Controller('productivity/domains')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class DomainsController {
  constructor(private readonly domainsService: DomainsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.domainsService.listDomains(
      user.id,
      includeArchived === 'true',
    );
  }

  @Post('defaults')
  initDefaults(@CurrentUser() user: AuthenticatedUser) {
    return this.domainsService.ensureDefaultDomains(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createDomainSchema)) body: any,
  ) {
    return this.domainsService.createDomain(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateDomainSchema)) body: any,
  ) {
    return this.domainsService.updateDomain(id, user.id, body);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.domainsService.deleteDomain(id, user.id);
  }
}
