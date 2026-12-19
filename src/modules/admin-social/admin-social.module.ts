import { Module } from '@nestjs/common';
import { AdminSocialController } from './admin-social.controller';

@Module({
  controllers: [AdminSocialController],
})
export class AdminSocialModule {}
