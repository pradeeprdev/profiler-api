import { Module } from '@nestjs/common';
import { AdminResumesController } from './admin-resumes.controller';

@Module({
  controllers: [AdminResumesController],
})
export class AdminResumesModule {}
