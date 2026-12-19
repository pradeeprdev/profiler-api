import { Controller, Get } from '@nestjs/common';
import { Role as PrismaRole } from '@prisma/client';
import { AdminPermission, AppScope, Role } from '../../shared/types';
import { RequiredAppScope } from '../../common/decorators/app-scope.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('admin/analytics')
@RequiredAppScope(AppScope.ADMIN)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminAnalyticsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  @RequirePermissions(AdminPermission.ANALYTICS_READ)
  async getPlatformAnalytics() {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      recentlyLoggedInUsers,
      newUsers30d,
      usersWithResumes,
      usersWithPosts,
      totalResumes,
      totalExports,
      totalPosts,
      totalMessages,
    ] = await Promise.all([
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
        },
      }),
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
          lastLoginAt: { gte: sevenDaysAgo },
        },
      }),
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
          createdAt: { gte: thirtyDaysAgo },
        },
      }),
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
          resumes: { some: {} },
        },
      }),
      this.prisma.user.count({
        where: {
          role: { in: [PrismaRole.MEMBER, PrismaRole.TEAM_LEAD, PrismaRole.MANAGER] },
          posts: { some: {} },
        },
      }),
      this.prisma.resume.count(),
      this.prisma.resumeExport.count(),
      this.prisma.post.count({ where: { isRemoved: false } }),
      this.prisma.message.count(),
    ]);

    return {
      acquisition: {
        totalUsers,
        newUsersLast30Days: newUsers30d,
      },
      retention: {
        activeLast7Days: recentlyLoggedInUsers,
        retentionRatePercent:
          totalUsers > 0
            ? Math.round((recentlyLoggedInUsers / totalUsers) * 100)
            : 0,
      },
      featureUsage: {
        usersWithResumes,
        usersWithPosts,
        totalResumes,
        totalExports,
        totalPosts,
        totalMessages,
      },
    };
  }
}
