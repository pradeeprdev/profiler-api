import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProfileVisibility } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyProfile(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: {
        experiences: true,
        educations: true,
        skills: true,
        certifications: true,
        achievements: true,
      },
    });
    if (!profile) {
      throw new NotFoundException('Profile not found');
    }
    return profile;
  }

  async updateMyProfile(userId: string, data: Record<string, unknown>) {
    return this.prisma.profile.upsert({
      where: { userId },
      update: data,
      create: {
        userId,
        displayName: (data.displayName as string) || 'User',
        ...data,
      },
    });
  }

  async updatePrivacy(
    userId: string,
    data: {
      visibility: ProfileVisibility;
      showEmail?: boolean;
      showPhone?: boolean;
      allowMessagesFromNonConnections?: boolean;
    },
  ) {
    return this.prisma.profile.update({
      where: { userId },
      data,
    });
  }

  async getPublicProfileByUsername(username: string, viewerUserId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: {
        profile: {
          include: {
            experiences: true,
            educations: true,
            skills: true,
            certifications: true,
            achievements: true,
          },
        },
      },
    });

    if (!user || !user.profile) {
      throw new NotFoundException('Profile not found');
    }

    const isOwner = viewerUserId === user.id;
    if (!isOwner && user.profile.visibility === ProfileVisibility.PRIVATE) {
      throw new ForbiddenException('This profile is private');
    }

    if (
      !isOwner &&
      user.profile.visibility === ProfileVisibility.CONNECTIONS_ONLY
    ) {
      if (!viewerUserId) {
        throw new ForbiddenException('This profile is only visible to connections');
      }
      const connection = await this.prisma.connection.findFirst({
        where: {
          status: 'ACCEPTED',
          OR: [
            { requesterId: user.id, addresseeId: viewerUserId },
            { requesterId: viewerUserId, addresseeId: user.id },
          ],
        },
      });
      if (!connection) {
        throw new ForbiddenException('This profile is only visible to connections');
      }
    }

    return {
      username: user.username,
      verificationStatus: user.verificationStatus,
      email: user.profile.showEmail || isOwner ? user.email : undefined,
      profile: {
        ...user.profile,
        phone: user.profile.showPhone || isOwner ? user.profile.phone : undefined,
      },
    };
  }

  async addExperience(userId: string, data: Record<string, unknown>) {
    const profile = await this.getMyProfile(userId);
    return this.prisma.experience.create({
      data: {
        profileId: profile.id,
        title: String(data.title),
        organization: String(data.organization),
        startDate: String(data.startDate),
        endDate: data.endDate ? String(data.endDate) : null,
        isCurrent: Boolean(data.isCurrent),
        location: data.location ? String(data.location) : null,
        description: data.description ? String(data.description) : null,
      },
    });
  }

  async addEducation(userId: string, data: Record<string, unknown>) {
    const profile = await this.getMyProfile(userId);
    return this.prisma.education.create({
      data: {
        profileId: profile.id,
        institution: String(data.institution),
        degree: String(data.degree),
        fieldOfStudy: data.fieldOfStudy ? String(data.fieldOfStudy) : null,
        startYear: Number(data.startYear),
        endYear: data.endYear ? Number(data.endYear) : null,
        description: data.description ? String(data.description) : null,
      },
    });
  }

  async addSkill(userId: string, data: { name: string; proficiency?: number }) {
    const profile = await this.getMyProfile(userId);
    return this.prisma.skill.create({
      data: { profileId: profile.id, ...data },
    });
  }

  async addCertification(userId: string, data: Record<string, unknown>) {
    const profile = await this.getMyProfile(userId);
    return this.prisma.certification.create({
      data: {
        profileId: profile.id,
        name: String(data.name),
        issuer: String(data.issuer),
        issuedDate: data.issuedDate ? String(data.issuedDate) : null,
        credentialUrl: data.credentialUrl ? String(data.credentialUrl) : null,
      },
    });
  }

  async addAchievement(userId: string, data: Record<string, unknown>) {
    const profile = await this.getMyProfile(userId);
    return this.prisma.achievement.create({
      data: {
        profileId: profile.id,
        title: String(data.title),
        description: data.description ? String(data.description) : null,
        achievedDate: data.achievedDate ? String(data.achievedDate) : null,
      },
    });
  }

  async applyImportedDraft(
    userId: string,
    draft: {
      fullName?: string;
      headline?: string | null;
      bio?: string | null;
      location?: string | null;
      phone?: string | null;
      website?: string | null;
      skills?: string[];
      experiences?: Array<{
        organization: string;
        title: string;
        location?: string | null;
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
      certifications?: Array<{
        name: string;
        issuer: string;
        issuedDate?: string | null;
        credentialUrl?: string | null;
      }>;
    },
  ) {
    const profile = await this.getMyProfile(userId);

    await this.prisma.$transaction(async (tx) => {
      if (draft.fullName || draft.headline || draft.phone) {
        await tx.user.update({
          where: { id: userId },
          data: {
            ...(draft.fullName ? { fullName: draft.fullName } : {}),
            ...(draft.headline ? { designation: draft.headline.slice(0, 100) } : {}),
            ...(draft.phone ? { phone: draft.phone.slice(0, 32) } : {}),
          },
        });
      }

      await tx.profile.update({
        where: { id: profile.id },
        data: {
          ...(draft.fullName ? { displayName: draft.fullName.slice(0, 80) } : {}),
          ...(draft.headline !== undefined ? { headline: draft.headline } : {}),
          ...(draft.bio !== undefined ? { bio: draft.bio } : {}),
          ...(draft.location !== undefined ? { location: draft.location } : {}),
          ...(draft.phone !== undefined ? { phone: draft.phone } : {}),
          ...(draft.website !== undefined ? { website: draft.website } : {}),
        },
      });

      const existingSkillNames = new Set(
        profile.skills.map((s) => s.name.toLowerCase()),
      );
      for (const skillName of draft.skills || []) {
        if (!existingSkillNames.has(skillName.toLowerCase())) {
          existingSkillNames.add(skillName.toLowerCase());
          await tx.skill.create({
            data: { profileId: profile.id, name: skillName },
          });
        }
      }

      const existingExpKeys = new Set(
        profile.experiences.map(
          (e) => `${e.organization.toLowerCase()}::${e.title.toLowerCase()}`,
        ),
      );
      for (const exp of draft.experiences || []) {
        const key = `${exp.organization.toLowerCase()}::${exp.title.toLowerCase()}`;
        if (!existingExpKeys.has(key)) {
          existingExpKeys.add(key);
          await tx.experience.create({
            data: {
              profileId: profile.id,
              organization: exp.organization,
              title: exp.title,
              location: exp.location ?? null,
              startDate: exp.startDate,
              endDate: exp.endDate ?? null,
              isCurrent: Boolean(exp.isCurrent),
              description: exp.description ?? null,
            },
          });
        }
      }

      const existingEduKeys = new Set(
        profile.educations.map(
          (ed) => `${ed.institution.toLowerCase()}::${ed.degree.toLowerCase()}`,
        ),
      );
      for (const edu of draft.educations || []) {
        const key = `${edu.institution.toLowerCase()}::${edu.degree.toLowerCase()}`;
        if (!existingEduKeys.has(key)) {
          existingEduKeys.add(key);
          await tx.education.create({
            data: {
              profileId: profile.id,
              institution: edu.institution,
              degree: edu.degree,
              fieldOfStudy: edu.fieldOfStudy ?? null,
              startYear: edu.startYear,
              endYear: edu.endYear ?? null,
              description: edu.description ?? null,
            },
          });
        }
      }

      const existingCertNames = new Set(
        profile.certifications.map((c) => c.name.toLowerCase()),
      );
      for (const cert of draft.certifications || []) {
        if (!existingCertNames.has(cert.name.toLowerCase())) {
          existingCertNames.add(cert.name.toLowerCase());
          await tx.certification.create({
            data: {
              profileId: profile.id,
              name: cert.name,
              issuer: cert.issuer || 'Verified Credential',
              issuedDate: cert.issuedDate ?? null,
              credentialUrl: cert.credentialUrl ?? null,
            },
          });
        }
      }
    });

    return this.getMyProfile(userId);
  }
}
