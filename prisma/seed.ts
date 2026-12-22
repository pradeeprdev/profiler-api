import 'dotenv/config';
import {
  PermissionAction,
  PermissionModule,
  PermissionScope,
  PrismaClient,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { seedPortfolioTemplates } from './portfolio-templates.seed';

const prisma = new PrismaClient();

const ALL_MODULES = Object.values(PermissionModule);
const ALL_ACTIONS = Object.values(PermissionAction);

function fullMatrix(scope: PermissionScope) {
  return ALL_MODULES.flatMap((module) =>
    ALL_ACTIONS.map((action) => ({ module, action, scope })),
  );
}

async function seedRoles() {
  const defaultRoles: Array<{
    key: Role;
    name: string;
    description: string;
    isAdminConsoleAllowed: boolean;
    permissions: Array<{
      module: PermissionModule;
      action: PermissionAction;
      scope: PermissionScope;
    }>;
  }> = [
    {
      key: Role.SUPER_ADMIN,
      name: 'Super Admin',
      description: 'Full unrestricted platform ownership and governance.',
      isAdminConsoleAllowed: true,
      permissions: fullMatrix(PermissionScope.ALL),
    },
    {
      key: Role.ADMIN,
      name: 'Admin',
      description: 'Platform administrator with user, role, and analytics management.',
      isAdminConsoleAllowed: true,
      permissions: [
        { module: PermissionModule.DASHBOARD, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.USERS, action: PermissionAction.CREATE, scope: PermissionScope.ALL },
        { module: PermissionModule.USERS, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.USERS, action: PermissionAction.UPDATE, scope: PermissionScope.ALL },
        { module: PermissionModule.ROLES, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.TEAMS, action: PermissionAction.CREATE, scope: PermissionScope.ALL },
        { module: PermissionModule.TEAMS, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.TEAMS, action: PermissionAction.UPDATE, scope: PermissionScope.ALL },
        { module: PermissionModule.TASKS, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.ANALYTICS, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.SETTINGS, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.AUDIT, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.PORTFOLIO_TEMPLATES, action: PermissionAction.CREATE, scope: PermissionScope.ALL },
        { module: PermissionModule.PORTFOLIO_TEMPLATES, action: PermissionAction.READ, scope: PermissionScope.ALL },
        { module: PermissionModule.PORTFOLIO_TEMPLATES, action: PermissionAction.UPDATE, scope: PermissionScope.ALL },
      ],
    },
    {
      key: Role.MANAGER,
      name: 'Manager',
      description: 'Leads teams, assigns tasks, and reviews team performance.',
      isAdminConsoleAllowed: false,
      permissions: [
        { module: PermissionModule.DASHBOARD, action: PermissionAction.READ, scope: PermissionScope.TEAM },
        { module: PermissionModule.TEAMS, action: PermissionAction.CREATE, scope: PermissionScope.TEAM },
        { module: PermissionModule.TEAMS, action: PermissionAction.READ, scope: PermissionScope.TEAM },
        { module: PermissionModule.TEAMS, action: PermissionAction.UPDATE, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.CREATE, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.READ, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.UPDATE, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.DELETE, scope: PermissionScope.TEAM },
        { module: PermissionModule.STORAGE, action: PermissionAction.CREATE, scope: PermissionScope.OWN },
        { module: PermissionModule.STORAGE, action: PermissionAction.READ, scope: PermissionScope.TEAM },
      ],
    },
    {
      key: Role.TEAM_LEAD,
      name: 'Team Lead',
      description: 'Coordinates squad execution, task assignments, and reviews.',
      isAdminConsoleAllowed: false,
      permissions: [
        { module: PermissionModule.DASHBOARD, action: PermissionAction.READ, scope: PermissionScope.TEAM },
        { module: PermissionModule.TEAMS, action: PermissionAction.READ, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.CREATE, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.READ, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.UPDATE, scope: PermissionScope.TEAM },
        { module: PermissionModule.STORAGE, action: PermissionAction.CREATE, scope: PermissionScope.OWN },
        { module: PermissionModule.STORAGE, action: PermissionAction.READ, scope: PermissionScope.TEAM },
      ],
    },
    {
      key: Role.MEMBER,
      name: 'Member',
      description: 'Standard workspace member managing own profile and assigned tasks.',
      isAdminConsoleAllowed: false,
      permissions: [
        { module: PermissionModule.DASHBOARD, action: PermissionAction.READ, scope: PermissionScope.OWN },
        { module: PermissionModule.TEAMS, action: PermissionAction.READ, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.CREATE, scope: PermissionScope.OWN },
        { module: PermissionModule.TASKS, action: PermissionAction.READ, scope: PermissionScope.TEAM },
        { module: PermissionModule.TASKS, action: PermissionAction.UPDATE, scope: PermissionScope.OWN },
        { module: PermissionModule.STORAGE, action: PermissionAction.CREATE, scope: PermissionScope.OWN },
        { module: PermissionModule.STORAGE, action: PermissionAction.READ, scope: PermissionScope.OWN },
      ],
    },
  ];

  for (const r of defaultRoles) {
    const roleDef = await prisma.roleDefinition.upsert({
      where: { key: r.key },
      update: {
        name: r.name,
        description: r.description,
        isSystem: true,
        isAdminConsoleAllowed: r.isAdminConsoleAllowed,
      },
      create: {
        key: r.key,
        name: r.name,
        description: r.description,
        isSystem: true,
        isAdminConsoleAllowed: r.isAdminConsoleAllowed,
      },
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: roleDef.id } });
    await prisma.rolePermission.createMany({
      data: r.permissions.map((p) => ({
        roleId: roleDef.id,
        module: p.module,
        action: p.action,
        scope: p.scope,
      })),
    });
  }
}

async function main() {
  await seedRoles();
  await seedPortfolioTemplates(prisma);

  const templates = [
    {
      slug: 'executive-classic',
      name: 'Executive Classic',
      description: 'Clean single-column layout for leadership and corporate roles.',
      category: 'professional',
      sortOrder: 1,
    },
    {
      slug: 'modern-minimal',
      name: 'Modern Minimal',
      description: 'Balanced typography-focused layout for engineering and product.',
      category: 'modern',
      sortOrder: 2,
    },
    {
      slug: 'creative-studio',
      name: 'Creative Studio',
      description: 'Structured two-column layout highlighting projects and skills.',
      category: 'creative',
      sortOrder: 3,
    },
    {
      slug: 'chartered-accountant',
      name: 'Chartered Accountant',
      description:
        'ATS-ready executive CV layout for Chartered Accountants featuring ICAI credentials, statutory audit mandates, articleship & partner track, and regulatory competencies.',
      category: 'finance',
      sortOrder: 4,
    },
    {
      slug: 'deedy-resume',
      name: 'Deedy Two-Column (LaTeX)',
      description:
        'High-density 1/3 + 2/3 LaTeX-grade resume with split-weight header, grouped tech stack, coding profiles, bold metric highlights, and .tex export.',
      category: 'engineering',
      sortOrder: 5,
    },
  ];

  for (const tpl of templates) {
    await prisma.resumeTemplate.upsert({
      where: { slug: tpl.slug },
      update: {},
      create: tpl,
    });
  }

  const defaultSettings = [
    {
      key: 'maintenanceMode',
      valueJson: { enabled: false, message: '' },
      description: 'Controls platform maintenance banner and access gate',
    },
    {
      key: 'featureFlags',
      valueJson: {
        socialFeed: true,
        messaging: true,
        resumePdfExport: true,
        resumeDocxExport: true,
      },
      description: 'Feature enable/disable controls',
    },
  ];

  for (const setting of defaultSettings) {
    await prisma.platformSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

  // Optional bootstrap SUPER_ADMIN via environment variables (falls back to default demo admin)
  const superAdminEmail =
    process.env.SEED_SUPER_ADMIN_EMAIL ||
    (process.env.SEED_SKIP_DEMO_USERS !== 'true'
      ? 'admin@profiler.local'
      : undefined);
  const superAdminPassword =
    process.env.SEED_SUPER_ADMIN_PASSWORD ||
    (process.env.SEED_SKIP_DEMO_USERS !== 'true' ? 'Admin@12345!' : undefined);
  if (superAdminEmail && superAdminPassword) {
    const passwordHash = await bcrypt.hash(superAdminPassword, 12);
    await prisma.user.upsert({
      where: { email: superAdminEmail.toLowerCase() },
      update: {},
      create: {
        email: superAdminEmail.toLowerCase(),
        username: process.env.SEED_SUPER_ADMIN_USERNAME || 'superadmin',
        fullName: process.env.SEED_SUPER_ADMIN_NAME || 'Platform Owner',
        designation: 'Platform Owner',
        department: 'Administration',
        passwordHash,
        role: Role.SUPER_ADMIN,
      },
    });
  }

  // Default sample member account for quick login convenience
  if (process.env.SEED_SKIP_DEMO_USERS !== 'true') {
    const memberHash = await bcrypt.hash('Member@12345!', 12);
    const member = await prisma.user.upsert({
      where: { email: 'member@profiler.local' },
      update: {},
      create: {
        email: 'member@profiler.local',
        username: 'alex_member',
        fullName: 'Alex Morgan',
        designation: 'Product Engineer',
        department: 'Engineering',
        passwordHash: memberHash,
        role: Role.MEMBER,
      },
    });
    await prisma.profile.upsert({
      where: { userId: member.id },
      update: {},
      create: {
        userId: member.id,
        displayName: 'Alex Morgan',
        headline: 'Product Engineer at Profiler',
      },
    });
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
