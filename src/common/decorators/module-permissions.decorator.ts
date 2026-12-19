import { SetMetadata } from '@nestjs/common';
import { PermissionAction, PermissionModule } from '../../shared/types';

export const MODULE_PERMISSIONS_KEY = 'modulePermissions';

export interface ModulePermissionRequirement {
  module: PermissionModule;
  action: PermissionAction;
}

export const RequireModulePermissions = (
  ...requirements: ModulePermissionRequirement[]
) => SetMetadata(MODULE_PERMISSIONS_KEY, requirements);
