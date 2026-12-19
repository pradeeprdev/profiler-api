import { Controller, Get } from '@nestjs/common';
import {
  AccountStatus as PrismaAccountStatus,
  Role as PrismaRole,
} from '@prisma/client';
import { AdminPermission, AppScope, Role } from '../../shared/types';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Controller('admin/dashboard')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminDashboardController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @RequirePermissions(AdminPermission.DASHBOARD_READ)
  async getDashboardMetrics() {
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalRegisteredUsers,
      activeUsers,
      dailyGrowth,
      weeklyGrowth,
      monthlyGrowth,
      totalResumesCreated,
      totalResumesDownloaded,
      totalPosts,
      totalLikes,
      totalComments,
      totalShares,
      totalConnections,
      recentAdminActivity,
    ] = await Promise.all([
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
        },
      }),
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
          status: PrismaAccountStatus.ACTIVE,
        },
      }),
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
          createdAt: { gte: startOfDay },
        },
      }),
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
          createdAt: { gte: sevenDaysAgo },
        },
      }),
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
          createdAt: { gte: thirtyDaysAgo },
        },
      }),
      this.prisma.resume.count(),
      this.prisma.resumeExport.count(),
      this.prisma.post.count({ where: { isRemoved: false } }),
      this.prisma.postLike.count(),
      this.prisma.postComment.count({ where: { isRemoved: false } }),
      this.prisma.postShare.count(),
      this.prisma.connection.count({ where: { status: 'ACCEPTED' } }),
      this.auditService.listRecent(15),
    ]);

    return {
      totalRegisteredUsers,
      activeUsers,
      newRegistrationsToday: dailyGrowth,
      growth: {
        daily: dailyGrowth,
        weekly: weeklyGrowth,
        monthly: monthlyGrowth,
      },
      totalResumesCreated,
      totalResumesDownloaded,
      totalPosts,
      engagementMetrics: {
        totalLikes,
        totalComments,
        totalShares,
        totalConnections,
      },
      recentAdminActivity,
    };
  }
}
