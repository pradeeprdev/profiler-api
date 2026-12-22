import { z } from 'zod';
import {
  PortfolioCategory,
  PortfolioSectionType,
} from '../types/portfolio';

export const safeUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      val.startsWith('/'),
    'URL must start with https://, http://, or /',
  );

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code');

export const templateThemeConfigSchema = z
  .object({
    mode: z.enum(['light', 'dark']),
    primaryColor: hexColorSchema,
    accentColor: hexColorSchema,
    backgroundColor: hexColorSchema,
    surfaceColor: hexColorSchema,
    textColor: hexColorSchema,
    headingFont: z.enum(['sans', 'serif', 'mono', 'display']),
    bodyFont: z.enum(['sans', 'serif', 'mono']),
    headingSize: z.enum(['sm', 'md', 'lg', 'xl']),
    contentWidth: z.enum(['narrow', 'medium', 'wide']),
    sectionSpacing: z.enum(['compact', 'normal', 'airy']),
    borderRadius: z.enum(['none', 'sm', 'md', 'lg', 'full']),
    cardStyle: z.enum(['flat', 'bordered', 'elevated', 'glass']),
    imageAspect: z.enum(['square', 'video', 'portrait', 'auto']),
    navStyle: z.enum(['minimal', 'floating', 'sidebar', 'top-bar']),
    animations: z.enum(['none', 'subtle', 'expressive']),
  })
  .strict();

export const partialTemplateThemeSchema = templateThemeConfigSchema.partial();

export const templateSectionConfigSchema = z
  .object({
    type: z.nativeEnum(PortfolioSectionType),
    label: z.string().trim().min(1).max(60),
    enabledByDefault: z.boolean(),
    variant: z.string().trim().min(1).max(40),
    placeholderTitle: z.string().trim().max(120).optional(),
    placeholderSubtitle: z.string().trim().max(240).optional(),
  })
  .strict();

export const layoutKeySchema = z.enum([
  'editorial-minimal',
  'modern-developer',
  'creative-studio',
  'swiss-grid',
  'dark-premium',
  'bento-portfolio',
  'personal-brand',
  'academic-fresher',
  'chartered-accountant',
]);

export const customizationOptionsSchema = z
  .object({
    allowModeToggle: z.boolean().default(true),
    allowColorEditing: z.boolean().default(true),
    allowFontEditing: z.boolean().default(true),
    allowLayoutSpacing: z.boolean().default(true),
    allowSectionReordering: z.boolean().default(true),
    presets: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(40),
          theme: partialTemplateThemeSchema,
        }),
      )
      .default([]),
  })
  .strict();

export const createPortfolioTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase kebab-case'),
    description: z.string().trim().min(5).max(800),
    category: z.nativeEnum(PortfolioCategory),
    styleTag: z.string().trim().min(2).max(40).default('Modern'),
    isFeatured: z.boolean().default(false),
    previewImageUrl: safeUrlSchema.nullable().optional(),
    desktopPreviewUrl: safeUrlSchema.nullable().optional(),
    mobilePreviewUrl: safeUrlSchema.nullable().optional(),
    layoutKey: layoutKeySchema,
    themeConfig: templateThemeConfigSchema,
    sections: z.array(templateSectionConfigSchema).min(1),
    heroVariant: z.string().trim().min(1).max(40).default('default'),
    projectsLayout: z.string().trim().min(1).max(40).default('grid'),
    responsiveConfig: z
      .object({
        mobileNav: z.enum(['drawer', 'compact']).default('drawer'),
        gridColumnsDesktop: z.number().int().min(1).max(4).default(2),
        gridColumnsTablet: z.number().int().min(1).max(3).default(2),
      })
      .default({
        mobileNav: 'drawer',
        gridColumnsDesktop: 2,
        gridColumnsTablet: 2,
      }),
    customizationOptions: customizationOptionsSchema.default({
      allowModeToggle: true,
      allowColorEditing: true,
      allowFontEditing: true,
      allowLayoutSpacing: true,
      allowSectionReordering: true,
      presets: [],
    }),
    changelog: z.string().trim().max(300).optional(),
  })
  .strict();

export const updatePortfolioTemplateSchema = createPortfolioTemplateSchema
  .partial()
  .extend({
    createNewVersion: z.boolean().default(false),
  });

export const createPortfolioSchema = z
  .object({
    templateId: z.string().min(1),
    title: z.string().trim().min(2).max(120).optional(),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
  })
  .strict();

export const updatePortfolioSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    isPrivate: z.boolean().optional(),
    fullName: z.string().trim().min(1).max(100).optional(),
    professionalTitle: z.string().trim().max(120).optional(),
    shortIntro: z.string().trim().max(400).nullable().optional(),
    aboutMe: z.string().trim().max(4000).nullable().optional(),
    profilePhotoUrl: safeUrlSchema.nullable().optional(),
    coverImageUrl: safeUrlSchema.nullable().optional(),
    location: z.string().trim().max(120).nullable().optional(),
    email: z.string().trim().email().nullable().optional().or(z.literal('')),
    phone: z.string().trim().max(40).nullable().optional(),
    showEmail: z.boolean().optional(),
    showPhone: z.boolean().optional(),
    resumeDocumentUrl: safeUrlSchema.nullable().optional(),
    socialLinksJson: z
      .object({
        github: safeUrlSchema.optional(),
        linkedin: safeUrlSchema.optional(),
        twitter: safeUrlSchema.optional(),
        dribbble: safeUrlSchema.optional(),
        behance: safeUrlSchema.optional(),
        website: safeUrlSchema.optional(),
      })
      .optional(),
    extraSectionsJson: z
      .object({
        achievements: z
          .array(
            z.object({
              id: z.string(),
              title: z.string().trim().min(1).max(160),
              subtitle: z.string().trim().max(160).optional(),
              description: z.string().trim().max(600).optional(),
              date: z.string().trim().max(40).optional(),
            }),
          )
          .default([]),
        awards: z
          .array(
            z.object({
              id: z.string(),
              title: z.string().trim().min(1).max(160),
              subtitle: z.string().trim().max(160).optional(),
              description: z.string().trim().max(600).optional(),
              date: z.string().trim().max(40).optional(),
            }),
          )
          .default([]),
        testimonials: z
          .array(
            z.object({
              id: z.string(),
              quote: z.string().trim().min(1).max(800),
              author: z.string().trim().min(1).max(100),
              role: z.string().trim().max(120).default(''),
            }),
          )
          .default([]),
        services: z
          .array(
            z.object({
              id: z.string(),
              title: z.string().trim().min(1).max(120),
              description: z.string().trim().max(600),
              rate: z.string().trim().max(60).optional(),
            }),
          )
          .default([]),
      })
      .optional(),
    seoTitle: z.string().trim().max(120).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
    ogImageUrl: safeUrlSchema.nullable().optional(),
    customDomain: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

export const updatePortfolioSectionsSchema = z
  .object({
    sections: z.array(
      z.object({
        id: z.string().min(1),
        title: z.string().trim().min(1).max(80),
        subtitle: z.string().trim().max(240).nullable().optional(),
        variant: z.string().trim().min(1).max(40),
        sortOrder: z.number().int().min(0),
        isVisible: z.boolean(),
      }),
    ),
  })
  .strict();

export const upsertPortfolioProjectSchema = z
  .object({
    title: z.string().trim().min(1).max(140),
    description: z.string().trim().min(1).max(2000),
    coverImageUrl: safeUrlSchema.nullable().optional(),
    galleryImages: z.array(safeUrlSchema).max(10).default([]),
    technologies: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    liveUrl: safeUrlSchema.nullable().optional(),
    githubUrl: safeUrlSchema.nullable().optional(),
    role: z.string().trim().max(80).nullable().optional(),
    isFeatured: z.boolean().default(false),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();

export const upsertPortfolioExperienceSchema = z
  .object({
    company: z.string().trim().min(1).max(120),
    designation: z.string().trim().min(1).max(120),
    employmentType: z.string().trim().max(60).nullable().optional(),
    startDate: z.string().trim().min(2).max(40),
    endDate: z.string().trim().max(40).nullable().optional(),
    isCurrent: z.boolean().default(false),
    description: z.string().trim().max(2000).nullable().optional(),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();

export const upsertPortfolioEducationSchema = z
  .object({
    institution: z.string().trim().min(1).max(160),
    degree: z.string().trim().min(1).max(140),
    fieldOfStudy: z.string().trim().max(140).nullable().optional(),
    duration: z.string().trim().min(2).max(60),
    description: z.string().trim().max(1200).nullable().optional(),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();

export const upsertPortfolioSkillSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    category: z.string().trim().min(1).max(60).default('Core'),
    proficiency: z.number().int().min(1).max(100).nullable().optional(),
    displayStyle: z.enum(['pill', 'bar', 'dot']).default('pill'),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();

export const upsertPortfolioCertificationSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    issuer: z.string().trim().min(1).max(140),
    issuedDate: z.string().trim().max(40).nullable().optional(),
    credentialUrl: safeUrlSchema.nullable().optional(),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();

export const upsertPortfolioPublicationSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    publisher: z.string().trim().min(1).max(140),
    publishedDate: z.string().trim().max(40).nullable().optional(),
    url: safeUrlSchema.nullable().optional(),
    summary: z.string().trim().max(1200).nullable().optional(),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();
