import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { AppScope, AuthenticatedUser, Role } from '../../shared/types';
import { upsertReviewSchema } from '../../shared/validation';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ReviewsService } from './reviews.service';

@Controller('productivity/reviews')
@RequiredAppScope(AppScope.WEB)
@Roles(Role.MEMBER, Role.TEAM_LEAD, Role.MANAGER)
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  getReview(
    @CurrentUser() user: AuthenticatedUser,
    @Query('periodType') periodType?: string,
    @Query('periodKey') periodKey?: string,
  ) {
    return this.reviewsService.getReview(user.id, periodType, periodKey);
  }

  @Put()
  upsertReview(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(upsertReviewSchema)) body: any,
  ) {
    return this.reviewsService.upsertReview(user.id, body);
  }
}
