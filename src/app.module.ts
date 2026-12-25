import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CacheModule } from './common/cache/cache.module';
import { AppScopeGuard } from './common/guards/app-scope.guard';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { JobsModule } from './common/jobs/jobs.module';
import { StorageModule } from './common/storage/storage.module';
import { HealthController } from './health.controller';
import { AdminAnalyticsModule } from './modules/admin-analytics/admin-analytics.module';
import { AdminDashboardModule } from './modules/admin-dashboard/admin-dashboard.module';
import { AdminManagementModule } from './modules/admin-management/admin-management.module';
import { AdminPortfolioTemplatesModule } from './modules/admin-portfolio-templates/admin-portfolio-templates.module';
import { AdminResumesModule } from './modules/admin-resumes/admin-resumes.module';
import { AdminRolesModule } from './modules/admin-roles/admin-roles.module';
import { AdminSettingsModule } from './modules/admin-settings/admin-settings.module';
import { AdminSocialModule } from './modules/admin-social/admin-social.module';
import { AdminUsersModule } from './modules/admin-users/admin-users.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { FilesModule } from './modules/files/files.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PortfoliosModule } from './modules/portfolios/portfolios.module';
import { ProductivityModule } from './modules/productivity/productivity.module';
import { ProfilesModule } from './modules/profiles/profiles.module';
import { ResumesModule } from './modules/resumes/resumes.module';
import { SocialModule } from './modules/social/social.module';
import { UsersModule } from './modules/users/users.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    PrismaModule,
    CacheModule,
    JobsModule,
    StorageModule,
    AuditModule,
    AuthModule,
    FilesModule,
    // User Application modules
    UsersModule,
    ProfilesModule,
    ResumesModule,
    SocialModule,
    MessagingModule,
    NotificationsModule,
    PortfoliosModule,
    ProductivityModule,
    // Admin Application modules
    AdminDashboardModule,
    AdminUsersModule,
    AdminRolesModule,
    AdminPortfolioTemplatesModule,
    AdminResumesModule,
    AdminSocialModule,
    AdminAnalyticsModule,
    AdminManagementModule,
    AdminSettingsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AppScopeGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
