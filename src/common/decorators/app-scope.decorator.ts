import { SetMetadata } from '@nestjs/common';
import { AppScope } from '../../shared/types';

export const APP_SCOPE_KEY = 'appScope';
export const RequiredAppScope = (scope: AppScope) =>
  SetMetadata(APP_SCOPE_KEY, scope);
