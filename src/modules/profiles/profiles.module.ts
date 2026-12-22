import { Module } from '@nestjs/common';
import { ProfileImportService } from './profile-import.service';
import { ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';

@Module({
  controllers: [ProfilesController],
  providers: [ProfilesService, ProfileImportService],
  exports: [ProfileImportService],
})
export class ProfilesModule {}
