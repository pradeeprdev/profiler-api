import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PortfolioSectionType as PrismaPortfolioSectionType,
  PortfolioStatus as PrismaPortfolioStatus,
  Prisma,
  TemplateStatus as PrismaTemplateStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, Role } from '../../shared/types';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class PortfoliosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listMyPortfolios(userId: string) {
    return this.prisma.portfolio.findMany({
      where: { userId },
      include: {
        template: {
          select: {
            id: true,
            name: true,
            slug: true,
            category: true,
            previewImageUrl: true,
          },
        },
        templateVersion: {
          select: { id: true, version: true, layoutKey: true },
        },
        theme: true,
        _count: { select: { projects: true, sections: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createPortfolio(
    user: AuthenticatedUser,
    input: { templateId: string; title?: string; slug?: string },
  ) {
    const template = await this.prisma.portfolioTemplate.findFirst({
      where: { id: input.templateId, status: PrismaTemplateStatus.PUBLISHED },
      include: { currentVersion: true },
    });
    if (!template || !template.currentVersion) {
      throw new NotFoundException('Published template not found');
    }

    const baseSlug = (input.slug || user.username)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-');
    let candidateSlug = baseSlug;
    const existingSlug = await this.prisma.portfolio.findUnique({
      where: { slug: candidateSlug },
    });
    if (existingSlug) {
      if (input.slug) {
        throw new ConflictException('Portfolio URL slug is already in use');
      }
      candidateSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
    }

    const version = template.currentVersion;
    const themeJson = version.themeConfigJson as Record<string, string>;
    const layoutJson = version.layoutConfigJson as {
      sections?: Array<{
        type: PrismaPortfolioSectionType;
        label: string;
        enabledByDefault: boolean;
        variant: string;
      }>;
    };

    const userProfile = await this.prisma.profile.findUnique({
      where: { userId: user.id },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const portfolio = await tx.portfolio.create({
        data: {
          userId: user.id,
          templateId: template.id,
          templateVersionId: version.id,
          title: input.title || `${user.fullName}'s ${template.name}`,
          slug: candidateSlug,
          fullName: user.fullName,
          professionalTitle: user.designation || userProfile?.headline || 'Builder & Creator',
          shortIntro:
            userProfile?.bio?.slice(0, 220) ||
            'Crafting thoughtful digital products, resilient systems, and meaningful user experiences.',
          aboutMe: userProfile?.bio || null,
          profilePhotoUrl: user.avatarUrl || null,
          location: userProfile?.location || null,
          email: user.email,
          phone: user.phone,
          seoTitle: `${user.fullName} — Portfolio`,
          seoDescription: `${user.fullName} (${user.designation || 'Portfolio'}) built with Profiler`,
        },
      });

      await tx.portfolioTheme.create({
        data: {
          portfolioId: portfolio.id,
          mode: themeJson.mode || 'light',
          primaryColor: themeJson.primaryColor || '#111827',
          accentColor: themeJson.accentColor || '#4f46e5',
          backgroundColor: themeJson.backgroundColor || '#ffffff',
          surfaceColor: themeJson.surfaceColor || '#f8fafc',
          textColor: themeJson.textColor || '#0f172a',
          headingFont: themeJson.headingFont || 'sans',
          bodyFont: themeJson.bodyFont || 'sans',
          headingSize: themeJson.headingSize || 'lg',
          contentWidth: themeJson.contentWidth || 'medium',
          sectionSpacing: themeJson.sectionSpacing || 'normal',
          borderRadius: themeJson.borderRadius || 'md',
          cardStyle: themeJson.cardStyle || 'bordered',
          imageAspect: themeJson.imageAspect || 'video',
          navStyle: themeJson.navStyle || 'minimal',
          animations: themeJson.animations || 'subtle',
        },
      });

      const sections = layoutJson.sections || [];
      if (sections.length > 0) {
        await tx.portfolioSection.createMany({
          data: sections.map((sec, idx) => ({
            portfolioId: portfolio.id,
            type: sec.type,
            title: sec.label,
            variant: sec.variant,
            sortOrder: idx,
            isVisible: sec.enabledByDefault,
          })),
        });
      }

      return portfolio;
    });

    await this.auditService.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'PORTFOLIO_CREATED',
      targetType: 'Portfolio',
      targetId: created.id,
      metadata: { templateId: template.id, slug: candidateSlug },
    });

    return this.getPortfolioForOwner(created.id, user.id);
  }

  async getPortfolioForOwner(portfolioId: string, userId: string) {
    const portfolio = await this.prisma.portfolio.findUnique({
      where: { id: portfolioId },
      include: this.fullPortfolioInclude(),
    });
    if (!portfolio) throw new NotFoundException('Portfolio not found');
    if (portfolio.userId !== userId) {
      throw new ForbiddenException('Access denied to portfolio');
    }
    return portfolio;
  }

  async getPublicPortfolioBySlug(slug: string) {
    const portfolio = await this.prisma.portfolio.findUnique({
      where: { slug },
      include: this.fullPortfolioInclude(),
    });
    if (
      !portfolio ||
      portfolio.status !== PrismaPortfolioStatus.PUBLISHED ||
      portfolio.isPrivate
    ) {
      throw new NotFoundException('Public portfolio not found');
    }

    // Never expose private account fields unless explicitly opted-in
    return {
      ...portfolio,
      email: portfolio.showEmail ? portfolio.email : null,
      phone: portfolio.showPhone ? portfolio.phone : null,
    };
  }

  async updatePortfolio(
    portfolioId: string,
    userId: string,
    body: Record<string, unknown>,
  ) {
    await this.assertOwner(portfolioId, userId);

    if (body.slug) {
      const taken = await this.prisma.portfolio.findUnique({
        where: { slug: String(body.slug) },
      });
      if (taken && taken.id !== portfolioId) {
        throw new ConflictException('Portfolio URL slug is already taken');
      }
    }

    const data: Prisma.PortfolioUpdateInput = {};
    const scalarFields = [
      'title',
      'slug',
      'isPrivate',
      'fullName',
      'professionalTitle',
      'shortIntro',
      'aboutMe',
      'profilePhotoUrl',
      'coverImageUrl',
      'location',
      'phone',
      'showEmail',
      'showPhone',
      'resumeDocumentUrl',
      'seoTitle',
      'seoDescription',
      'ogImageUrl',
      'customDomain',
    ] as const;

    for (const f of scalarFields) {
      if (body[f] !== undefined) {
        (data as Record<string, unknown>)[f] = body[f];
      }
    }
    if (body.email !== undefined) {
      data.email = body.email === '' ? null : (body.email as string | null);
    }
    if (body.socialLinksJson !== undefined) {
      data.socialLinksJson = body.socialLinksJson as Prisma.InputJsonValue;
    }
    if (body.extraSectionsJson !== undefined) {
      data.extraSectionsJson = body.extraSectionsJson as Prisma.InputJsonValue;
    }

    await this.prisma.portfolio.update({
      where: { id: portfolioId },
      data,
    });

    return this.getPortfolioForOwner(portfolioId, userId);
  }

  async updateTheme(
    portfolioId: string,
    userId: string,
    theme: Record<string, unknown>,
  ) {
    await this.assertOwner(portfolioId, userId);
    return this.prisma.portfolioTheme.upsert({
      where: { portfolioId },
      update: theme,
      create: { portfolioId, ...theme },
    });
  }

  async updateSections(
    portfolioId: string,
    userId: string,
    sections: Array<{
      id: string;
      title: string;
      subtitle?: string | null;
      variant: string;
      sortOrder: number;
      isVisible: boolean;
    }>,
  ) {
    await this.assertOwner(portfolioId, userId);

    await this.prisma.$transaction(
      sections.map((s) =>
        this.prisma.portfolioSection.updateMany({
          where: { id: s.id, portfolioId },
          data: {
            title: s.title,
            subtitle: s.subtitle ?? null,
            variant: s.variant,
            sortOrder: s.sortOrder,
            isVisible: s.isVisible,
          },
        }),
      ),
    );

    return this.prisma.portfolioSection.findMany({
      where: { portfolioId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async publish(portfolioId: string, user: AuthenticatedUser) {
    await this.assertOwner(portfolioId, user.id);
    const updated = await this.prisma.portfolio.update({
      where: { id: portfolioId },
      data: {
        status: PrismaPortfolioStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });
    await this.auditService.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'PORTFOLIO_PUBLISHED',
      targetType: 'Portfolio',
      targetId: portfolioId,
      metadata: { slug: updated.slug },
    });
    return this.getPortfolioForOwner(portfolioId, user.id);
  }

  async unpublish(portfolioId: string, user: AuthenticatedUser) {
    await this.assertOwner(portfolioId, user.id);
    await this.prisma.portfolio.update({
      where: { id: portfolioId },
      data: { status: PrismaPortfolioStatus.DRAFT },
    });
    await this.auditService.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'PORTFOLIO_UNPUBLISHED',
      targetType: 'Portfolio',
      targetId: portfolioId,
    });
    return this.getPortfolioForOwner(portfolioId, user.id);
  }

  async deletePortfolio(portfolioId: string, user: AuthenticatedUser) {
    await this.assertOwner(portfolioId, user.id);
    await this.prisma.portfolio.delete({ where: { id: portfolioId } });
    await this.auditService.record({
      actorId: user.id,
      actorRole: user.role,
      action: 'PORTFOLIO_DELETED',
      targetType: 'Portfolio',
      targetId: portfolioId,
    });
    return { deleted: true };
  }

  // Sub-resource CRUD helpers with strict ownership check
  async createSubItem(
    model:
      | 'portfolioProject'
      | 'portfolioExperience'
      | 'portfolioEducation'
      | 'portfolioSkill'
      | 'portfolioCertification'
      | 'portfolioPublication',
    portfolioId: string,
    userId: string,
    data: Record<string, unknown>,
  ) {
    await this.assertOwner(portfolioId, userId);
    return (this.prisma[model] as any).create({
      data: { ...data, portfolioId },
    });
  }

  async updateSubItem(
    model:
      | 'portfolioProject'
      | 'portfolioExperience'
      | 'portfolioEducation'
      | 'portfolioSkill'
      | 'portfolioCertification'
      | 'portfolioPublication',
    portfolioId: string,
    itemId: string,
    userId: string,
    data: Record<string, unknown>,
  ) {
    await this.assertOwner(portfolioId, userId);
    const existing = await (this.prisma[model] as any).findFirst({
      where: { id: itemId, portfolioId },
    });
    if (!existing) throw new NotFoundException('Item not found');
    return (this.prisma[model] as any).update({
      where: { id: itemId },
      data,
    });
  }

  async deleteSubItem(
    model:
      | 'portfolioProject'
      | 'portfolioExperience'
      | 'portfolioEducation'
      | 'portfolioSkill'
      | 'portfolioCertification'
      | 'portfolioPublication',
    portfolioId: string,
    itemId: string,
    userId: string,
  ) {
    await this.assertOwner(portfolioId, userId);
    const res = await (this.prisma[model] as any).deleteMany({
      where: { id: itemId, portfolioId },
    });
    if (res.count === 0) throw new BadRequestException('Item not found');
    return { deleted: true };
  }

  async applyImportedDraftToPortfolio(
    portfolioId: string,
    userId: string,
    draft: {
      fullName?: string;
      headline?: string | null;
      bio?: string | null;
      location?: string | null;
      email?: string | null;
      phone?: string | null;
      socialLinks?: Record<string, string>;
      skills?: string[];
      experiences?: Array<{
        organization: string;
        title: string;
        startDate: string;
        endDate?: string | null;
        isCurrent?: boolean;
        description?: string | null;
      }>;
      educations?: Array<{
        institution: string;
        degree: string;
        fieldOfStudy?: string | null;
        startYear: number;
        endYear?: number | null;
        description?: string | null;
      }>;
      projects?: Array<{
        title: string;
        description: string;
        role?: string | null;
        technologies?: string[];
        liveUrl?: string | null;
        githubUrl?: string | null;
      }>;
      certifications?: Array<{
        name: string;
        issuer: string;
        issuedDate?: string | null;
        credentialUrl?: string | null;
      }>;
    },
  ) {
    await this.assertOwner(portfolioId, userId);
    const existing = await this.getPortfolioForOwner(portfolioId, userId);

    await this.prisma.$transaction(async (tx) => {
      const mergedSocial = {
        ...((existing.socialLinksJson as Record<string, string>) || {}),
        ...(draft.socialLinks || {}),
      };

      await tx.portfolio.update({
        where: { id: portfolioId },
        data: {
          ...(draft.fullName ? { fullName: draft.fullName } : {}),
          ...(draft.headline ? { professionalTitle: draft.headline } : {}),
          ...(draft.bio ? { shortIntro: draft.bio.slice(0, 260), aboutMe: draft.bio } : {}),
          ...(draft.location ? { location: draft.location } : {}),
          ...(draft.email ? { email: draft.email } : {}),
          ...(draft.phone ? { phone: draft.phone } : {}),
          socialLinksJson: mergedSocial as Prisma.InputJsonValue,
        },
      });

      const existingSkills = new Set(
        existing.skills.map((s) => s.name.toLowerCase()),
      );
      let skillOrder = existing.skills.length;
      for (const name of draft.skills || []) {
        if (!existingSkills.has(name.toLowerCase())) {
          existingSkills.add(name.toLowerCase());
          await tx.portfolioSkill.create({
            data: { portfolioId, name, sortOrder: skillOrder++ },
          });
        }
      }

      const existingExps = new Set(
        existing.experiences.map(
          (e) => `${e.company.toLowerCase()}::${e.designation.toLowerCase()}`,
        ),
      );
      let expOrder = existing.experiences.length;
      for (const exp of draft.experiences || []) {
        const key = `${exp.organization.toLowerCase()}::${exp.title.toLowerCase()}`;
        if (!existingExps.has(key)) {
          existingExps.add(key);
          await tx.portfolioExperience.create({
            data: {
              portfolioId,
              company: exp.organization,
              designation: exp.title,
              startDate: exp.startDate,
              endDate: exp.endDate ?? null,
              isCurrent: Boolean(exp.isCurrent),
              description: exp.description ?? null,
              sortOrder: expOrder++,
            },
          });
        }
      }

      const existingEdus = new Set(
        existing.educations.map(
          (ed) => `${ed.institution.toLowerCase()}::${ed.degree.toLowerCase()}`,
        ),
      );
      let eduOrder = existing.educations.length;
      for (const ed of draft.educations || []) {
        const key = `${ed.institution.toLowerCase()}::${ed.degree.toLowerCase()}`;
        if (!existingEdus.has(key)) {
          existingEdus.add(key);
          await tx.portfolioEducation.create({
            data: {
              portfolioId,
              institution: ed.institution,
              degree: ed.degree,
              fieldOfStudy: ed.fieldOfStudy ?? null,
              duration: ed.endYear
                ? `${ed.startYear} – ${ed.endYear}`
                : String(ed.startYear),
              description: ed.description ?? null,
              sortOrder: eduOrder++,
            },
          });
        }
      }

      const existingProjects = new Set(
        existing.projects.map((p) => p.title.toLowerCase()),
      );
      let projOrder = existing.projects.length;
      for (const proj of draft.projects || []) {
        if (!existingProjects.has(proj.title.toLowerCase())) {
          existingProjects.add(proj.title.toLowerCase());
          await tx.portfolioProject.create({
            data: {
              portfolioId,
              title: proj.title,
              description: proj.description || proj.title,
              role: proj.role ?? null,
              technologies: proj.technologies || [],
              liveUrl: proj.liveUrl ?? null,
              githubUrl: proj.githubUrl ?? null,
              sortOrder: projOrder++,
            },
          });
        }
      }

      const existingCerts = new Set(
        existing.certifications.map((c) => c.name.toLowerCase()),
      );
      let certOrder = existing.certifications.length;
      for (const cert of draft.certifications || []) {
        if (!existingCerts.has(cert.name.toLowerCase())) {
          existingCerts.add(cert.name.toLowerCase());
          await tx.portfolioCertification.create({
            data: {
              portfolioId,
              name: cert.name,
              issuer: cert.issuer || 'Verified Credential',
              issuedDate: cert.issuedDate ?? null,
              credentialUrl: cert.credentialUrl ?? null,
              sortOrder: certOrder++,
            },
          });
        }
      }
    });

    return this.getPortfolioForOwner(portfolioId, userId);
  }

  private async assertOwner(portfolioId: string, userId: string) {
    const p = await this.prisma.portfolio.findUnique({
      where: { id: portfolioId },
      select: { id: true, userId: true },
    });
    if (!p) throw new NotFoundException('Portfolio not found');
    if (p.userId !== userId) {
      throw new ForbiddenException('You do not own this portfolio');
    }
    return p;
  }

  private fullPortfolioInclude() {
    return {
      template: true,
      templateVersion: true,
      theme: true,
      sections: { orderBy: { sortOrder: 'asc' as const } },
      projects: { orderBy: { sortOrder: 'asc' as const } },
      experiences: { orderBy: { sortOrder: 'asc' as const } },
      educations: { orderBy: { sortOrder: 'asc' as const } },
      skills: { orderBy: { sortOrder: 'asc' as const } },
      certifications: { orderBy: { sortOrder: 'asc' as const } },
      publications: { orderBy: { sortOrder: 'asc' as const } },
    };
  }
}
