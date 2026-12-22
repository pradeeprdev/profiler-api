import {
  PortfolioCategory,
  PortfolioSectionType,
  Prisma,
  PrismaClient,
  TemplateStatus,
} from '@prisma/client';

interface SeedTemplateInput {
  name: string;
  slug: string;
  description: string;
  category: PortfolioCategory;
  styleTag: string;
  isFeatured: boolean;
  layoutKey: string;
  themeConfig: Record<string, unknown>;
  sections: Array<{
    type: PortfolioSectionType;
    label: string;
    enabledByDefault: boolean;
    variant: string;
  }>;
  presets: Array<{ name: string; theme: Record<string, unknown> }>;
}

const TEMPLATES: SeedTemplateInput[] = [
  {
    name: 'Editorial Minimal',
    slug: 'editorial-minimal',
    description:
      'Magazine-grade black and white portfolio with large serif headings, restrained whitespace, and editorial case-study presentation.',
    category: PortfolioCategory.MINIMAL_PORTFOLIO,
    styleTag: 'Editorial',
    isFeatured: true,
    layoutKey: 'editorial-minimal',
    themeConfig: {
      mode: 'light',
      primaryColor: '#111111',
      accentColor: '#52525b',
      backgroundColor: '#fafafa',
      surfaceColor: '#ffffff',
      textColor: '#111111',
      headingFont: 'serif',
      bodyFont: 'sans',
      headingSize: 'xl',
      contentWidth: 'narrow',
      sectionSpacing: 'airy',
      borderRadius: 'none',
      cardStyle: 'flat',
      imageAspect: 'video',
      navStyle: 'minimal',
      animations: 'subtle',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: 'Editorial Cover', enabledByDefault: true, variant: 'editorial' },
      { type: PortfolioSectionType.ABOUT, label: 'Manifesto', enabledByDefault: true, variant: 'two-column' },
      { type: PortfolioSectionType.PROJECTS, label: 'Selected Works', enabledByDefault: true, variant: 'editorial-list' },
      { type: PortfolioSectionType.EXPERIENCE, label: 'Career Index', enabledByDefault: true, variant: 'minimal-rows' },
      { type: PortfolioSectionType.PUBLICATIONS, label: 'Writing & Essays', enabledByDefault: true, variant: 'list' },
      { type: PortfolioSectionType.SKILLS, label: 'Disciplines', enabledByDefault: true, variant: 'inline' },
      { type: PortfolioSectionType.CONTACT, label: 'Inquiries', enabledByDefault: true, variant: 'minimal' },
    ],
    presets: [
      { name: 'Monochrome Paper', theme: { backgroundColor: '#fafafa', surfaceColor: '#ffffff', textColor: '#111111', primaryColor: '#111111' } },
      { name: 'Warm Ivory', theme: { backgroundColor: '#f7f4ef', surfaceColor: '#fffdf9', textColor: '#1c1917', primaryColor: '#292524' } },
    ],
  },
  {
    name: 'Modern Developer',
    slug: 'modern-developer',
    description:
      'Engineering-first portfolio featuring architecture highlights, GitHub contribution activity visual, stack proficiency, and career timeline.',
    category: PortfolioCategory.DEVELOPER_PORTFOLIO,
    styleTag: 'Technical',
    isFeatured: true,
    layoutKey: 'modern-developer',
    themeConfig: {
      mode: 'dark',
      primaryColor: '#10b981',
      accentColor: '#38bdf8',
      backgroundColor: '#0b0f17',
      surfaceColor: '#111827',
      textColor: '#f1f5f9',
      headingFont: 'sans',
      bodyFont: 'mono',
      headingSize: 'lg',
      contentWidth: 'medium',
      sectionSpacing: 'normal',
      borderRadius: 'md',
      cardStyle: 'bordered',
      imageAspect: 'video',
      navStyle: 'top-bar',
      animations: 'subtle',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: 'Developer Intro', enabledByDefault: true, variant: 'terminal' },
      { type: PortfolioSectionType.SKILLS, label: 'Tech Stack', enabledByDefault: true, variant: 'grouped-pills' },
      { type: PortfolioSectionType.PROJECTS, label: 'Open Source & Systems', enabledByDefault: true, variant: 'repo-cards' },
      { type: PortfolioSectionType.EXPERIENCE, label: 'Engineering Timeline', enabledByDefault: true, variant: 'timeline' },
      { type: PortfolioSectionType.CERTIFICATIONS, label: 'Certifications', enabledByDefault: true, variant: 'compact' },
      { type: PortfolioSectionType.RESUME, label: 'Curriculum Vitae', enabledByDefault: true, variant: 'banner' },
      { type: PortfolioSectionType.CONTACT, label: 'Connect', enabledByDefault: true, variant: 'compact' },
    ],
    presets: [
      { name: 'Terminal Emerald', theme: { mode: 'dark', backgroundColor: '#0b0f17', surfaceColor: '#111827', primaryColor: '#10b981', accentColor: '#38bdf8', textColor: '#f1f5f9' } },
      { name: 'Daylight Code', theme: { mode: 'light', backgroundColor: '#f8fafc', surfaceColor: '#ffffff', primaryColor: '#0f766e', accentColor: '#0284c7', textColor: '#0f172a' } },
    ],
  },
  {
    name: 'Creative Studio',
    slug: 'creative-studio',
    description:
      'Bold agency-grade visual showcase with oversized display typography, asymmetric project galleries, and image-led storytelling.',
    category: PortfolioCategory.CREATIVE_PROFESSIONAL,
    styleTag: 'Visual',
    isFeatured: true,
    layoutKey: 'creative-studio',
    themeConfig: {
      mode: 'light',
      primaryColor: '#c2410c',
      accentColor: '#18181b',
      backgroundColor: '#f5f2eb',
      surfaceColor: '#ffffff',
      textColor: '#18181b',
      headingFont: 'display',
      bodyFont: 'sans',
      headingSize: 'xl',
      contentWidth: 'wide',
      sectionSpacing: 'airy',
      borderRadius: 'lg',
      cardStyle: 'elevated',
      imageAspect: 'portrait',
      navStyle: 'floating',
      animations: 'expressive',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: 'Studio Statement', enabledByDefault: true, variant: 'full-bleed' },
      { type: PortfolioSectionType.PROJECTS, label: 'Featured Gallery', enabledByDefault: true, variant: 'asymmetric-masonry' },
      { type: PortfolioSectionType.SERVICES, label: 'Capabilities', enabledByDefault: true, variant: 'columns' },
      { type: PortfolioSectionType.ABOUT, label: 'Studio Story', enabledByDefault: true, variant: 'editorial' },
      { type: PortfolioSectionType.AWARDS, label: 'Recognition', enabledByDefault: true, variant: 'list' },
      { type: PortfolioSectionType.TESTIMONIALS, label: 'Client Voices', enabledByDefault: true, variant: 'quotes' },
      { type: PortfolioSectionType.CONTACT, label: 'Start a Project', enabledByDefault: true, variant: 'bold-cta' },
    ],
    presets: [
      { name: 'Terracotta Editorial', theme: { backgroundColor: '#f5f2eb', surfaceColor: '#ffffff', primaryColor: '#c2410c', textColor: '#18181b' } },
      { name: 'Cobalt Gallery', theme: { backgroundColor: '#f3f4f6', surfaceColor: '#ffffff', primaryColor: '#1d4ed8', textColor: '#111827' } },
    ],
  },
  {
    name: 'Swiss Grid',
    slug: 'swiss-grid',
    description:
      'Disciplined modernist layout grounded in strict grid lines, numbered sections, razor-sharp alignment, and neutral Swiss typography.',
    category: PortfolioCategory.UI_UX_DESIGNER,
    styleTag: 'Architectural',
    isFeatured: false,
    layoutKey: 'swiss-grid',
    themeConfig: {
      mode: 'light',
      primaryColor: '#dc2626',
      accentColor: '#171717',
      backgroundColor: '#f4f4f0',
      surfaceColor: '#ffffff',
      textColor: '#171717',
      headingFont: 'sans',
      bodyFont: 'sans',
      headingSize: 'lg',
      contentWidth: 'wide',
      sectionSpacing: 'normal',
      borderRadius: 'none',
      cardStyle: 'bordered',
      imageAspect: 'square',
      navStyle: 'top-bar',
      animations: 'none',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: '01 / Overview', enabledByDefault: true, variant: 'swiss-header' },
      { type: PortfolioSectionType.PROJECTS, label: '02 / Case Studies', enabledByDefault: true, variant: 'numbered-grid' },
      { type: PortfolioSectionType.EXPERIENCE, label: '03 / Practice', enabledByDefault: true, variant: 'table-rows' },
      { type: PortfolioSectionType.EDUCATION, label: '04 / Studies', enabledByDefault: true, variant: 'table-rows' },
      { type: PortfolioSectionType.SKILLS, label: '05 / Toolkit', enabledByDefault: true, variant: 'grid' },
      { type: PortfolioSectionType.CONTACT, label: '06 / Contact', enabledByDefault: true, variant: 'grid' },
    ],
    presets: [
      { name: 'Zurich Red', theme: { backgroundColor: '#f4f4f0', surfaceColor: '#ffffff', primaryColor: '#dc2626', textColor: '#171717' } },
      { name: 'Graphite Mono', theme: { backgroundColor: '#efefef', surfaceColor: '#ffffff', primaryColor: '#171717', textColor: '#171717' } },
    ],
  },
  {
    name: 'Dark Premium',
    slug: 'dark-premium',
    description:
      'High-contrast obsidian product portfolio with luminous gradients, refined glass surfaces, and crisp interactive project cards.',
    category: PortfolioCategory.PRODUCT_DESIGNER,
    styleTag: 'Obsidian',
    isFeatured: true,
    layoutKey: 'dark-premium',
    themeConfig: {
      mode: 'dark',
      primaryColor: '#818cf8',
      accentColor: '#c084fc',
      backgroundColor: '#09090b',
      surfaceColor: '#18181b',
      textColor: '#fafafa',
      headingFont: 'sans',
      bodyFont: 'sans',
      headingSize: 'xl',
      contentWidth: 'medium',
      sectionSpacing: 'airy',
      borderRadius: 'lg',
      cardStyle: 'glass',
      imageAspect: 'video',
      navStyle: 'floating',
      animations: 'expressive',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: 'Spotlight', enabledByDefault: true, variant: 'aurora' },
      { type: PortfolioSectionType.PROJECTS, label: 'Product Craft', enabledByDefault: true, variant: 'glass-showcase' },
      { type: PortfolioSectionType.EXPERIENCE, label: 'Experience', enabledByDefault: true, variant: 'cards' },
      { type: PortfolioSectionType.SKILLS, label: 'Capabilities', enabledByDefault: true, variant: 'pills' },
      { type: PortfolioSectionType.TESTIMONIALS, label: 'Endorsements', enabledByDefault: true, variant: 'cards' },
      { type: PortfolioSectionType.CONTACT, label: 'Get in Touch', enabledByDefault: true, variant: 'aurora-cta' },
    ],
    presets: [
      { name: 'Indigo Aurora', theme: { mode: 'dark', backgroundColor: '#09090b', surfaceColor: '#18181b', primaryColor: '#818cf8', accentColor: '#c084fc', textColor: '#fafafa' } },
      { name: 'Midnight Cyan', theme: { mode: 'dark', backgroundColor: '#050814', surfaceColor: '#0f172a', primaryColor: '#22d3ee', accentColor: '#3b82f6', textColor: '#f8fafc' } },
    ],
  },
  {
    name: 'Bento Portfolio',
    slug: 'bento-portfolio',
    description:
      'Interactive modular bento-grid composition balancing bio, skills, achievements, featured projects, and contact tiles.',
    category: PortfolioCategory.SOFTWARE_ENGINEER,
    styleTag: 'Bento',
    isFeatured: false,
    layoutKey: 'bento-portfolio',
    themeConfig: {
      mode: 'light',
      primaryColor: '#4f46e5',
      accentColor: '#0ea5e9',
      backgroundColor: '#f1f5f9',
      surfaceColor: '#ffffff',
      textColor: '#0f172a',
      headingFont: 'sans',
      bodyFont: 'sans',
      headingSize: 'lg',
      contentWidth: 'wide',
      sectionSpacing: 'compact',
      borderRadius: 'lg',
      cardStyle: 'bordered',
      imageAspect: 'square',
      navStyle: 'floating',
      animations: 'subtle',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: 'Bento Identity', enabledByDefault: true, variant: 'bento-hero' },
      { type: PortfolioSectionType.PROJECTS, label: 'Featured Builds', enabledByDefault: true, variant: 'bento-cards' },
      { type: PortfolioSectionType.SKILLS, label: 'Stack Matrix', enabledByDefault: true, variant: 'bento-tile' },
      { type: PortfolioSectionType.ACHIEVEMENTS, label: 'Milestones', enabledByDefault: true, variant: 'bento-tile' },
      { type: PortfolioSectionType.EXPERIENCE, label: 'Roles', enabledByDefault: true, variant: 'compact-list' },
      { type: PortfolioSectionType.CONTACT, label: 'Reach Out', enabledByDefault: true, variant: 'bento-tile' },
    ],
    presets: [
      { name: 'Cloud Slate', theme: { mode: 'light', backgroundColor: '#f1f5f9', surfaceColor: '#ffffff', primaryColor: '#4f46e5', textColor: '#0f172a' } },
      { name: 'Carbon Bento', theme: { mode: 'dark', backgroundColor: '#0a0a0a', surfaceColor: '#171717', primaryColor: '#6366f1', textColor: '#f5f5f5' } },
    ],
  },
  {
    name: 'Personal Brand',
    slug: 'personal-brand',
    description:
      'Executive & consultant narrative layout spotlighting portrait photography, career trajectory, client testimonials, and advisory services.',
    category: PortfolioCategory.EXECUTIVE_PROFESSIONAL,
    styleTag: 'Executive',
    isFeatured: false,
    layoutKey: 'personal-brand',
    themeConfig: {
      mode: 'light',
      primaryColor: '#14532d',
      accentColor: '#b45309',
      backgroundColor: '#fafaf9',
      surfaceColor: '#ffffff',
      textColor: '#1c1917',
      headingFont: 'serif',
      bodyFont: 'sans',
      headingSize: 'lg',
      contentWidth: 'medium',
      sectionSpacing: 'airy',
      borderRadius: 'md',
      cardStyle: 'elevated',
      imageAspect: 'portrait',
      navStyle: 'top-bar',
      animations: 'subtle',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: 'Portrait Intro', enabledByDefault: true, variant: 'split-portrait' },
      { type: PortfolioSectionType.ABOUT, label: 'Executive Summary', enabledByDefault: true, variant: 'narrative' },
      { type: PortfolioSectionType.SERVICES, label: 'Advisory & Services', enabledByDefault: true, variant: 'cards' },
      { type: PortfolioSectionType.EXPERIENCE, label: 'Leadership Journey', enabledByDefault: true, variant: 'timeline' },
      { type: PortfolioSectionType.TESTIMONIALS, label: 'Testimonials', enabledByDefault: true, variant: 'quotes' },
      { type: PortfolioSectionType.PROJECTS, label: 'Key Initiatives', enabledByDefault: true, variant: 'grid' },
      { type: PortfolioSectionType.CONTACT, label: 'Book a Conversation', enabledByDefault: true, variant: 'card' },
    ],
    presets: [
      { name: 'Forest & Amber', theme: { backgroundColor: '#fafaf9', surfaceColor: '#ffffff', primaryColor: '#14532d', accentColor: '#b45309', textColor: '#1c1917' } },
      { name: 'Navy Classic', theme: { backgroundColor: '#f8fafc', surfaceColor: '#ffffff', primaryColor: '#1e3a8a', accentColor: '#0284c7', textColor: '#0f172a' } },
    ],
  },
  {
    name: 'Academic / Fresher',
    slug: 'academic-fresher',
    description:
      'Education-forward layout highlighting degree credentials, internships, certifications, academic projects, and one-click resume download.',
    category: PortfolioCategory.STUDENT_FRESHER,
    styleTag: 'Academic',
    isFeatured: false,
    layoutKey: 'academic-fresher',
    themeConfig: {
      mode: 'light',
      primaryColor: '#2563eb',
      accentColor: '#0d9488',
      backgroundColor: '#ffffff',
      surfaceColor: '#f8fafc',
      textColor: '#0f172a',
      headingFont: 'sans',
      bodyFont: 'sans',
      headingSize: 'md',
      contentWidth: 'medium',
      sectionSpacing: 'normal',
      borderRadius: 'md',
      cardStyle: 'bordered',
      imageAspect: 'video',
      navStyle: 'top-bar',
      animations: 'subtle',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: 'Introduction', enabledByDefault: true, variant: 'clean-banner' },
      { type: PortfolioSectionType.EDUCATION, label: 'Education', enabledByDefault: true, variant: 'highlight-cards' },
      { type: PortfolioSectionType.EXPERIENCE, label: 'Internships & Experience', enabledByDefault: true, variant: 'timeline' },
      { type: PortfolioSectionType.PROJECTS, label: 'Academic & Personal Projects', enabledByDefault: true, variant: 'grid' },
      { type: PortfolioSectionType.SKILLS, label: 'Skills', enabledByDefault: true, variant: 'bars' },
      { type: PortfolioSectionType.CERTIFICATIONS, label: 'Certifications', enabledByDefault: true, variant: 'cards' },
      { type: PortfolioSectionType.RESUME, label: 'Resume Download', enabledByDefault: true, variant: 'cta-bar' },
      { type: PortfolioSectionType.CONTACT, label: 'Contact', enabledByDefault: true, variant: 'minimal' },
    ],
    presets: [
      { name: 'Campus Blue', theme: { backgroundColor: '#ffffff', surfaceColor: '#f8fafc', primaryColor: '#2563eb', accentColor: '#0d9488', textColor: '#0f172a' } },
      { name: 'Scholarly Slate', theme: { backgroundColor: '#f8fafc', surfaceColor: '#ffffff', primaryColor: '#334155', accentColor: '#2563eb', textColor: '#0f172a' } },
    ],
  },
  {
    name: 'Chartered Accountant',
    slug: 'chartered-accountant',
    description:
      'Executive advisory and assurance portfolio crafted for Chartered Accountants—spotlighting statutory audit mandates, tax & FEMA advisory, professional fellowships, regulatory competencies, and consultation booking.',
    category: PortfolioCategory.EXECUTIVE_PROFESSIONAL,
    styleTag: 'Advisory',
    isFeatured: true,
    layoutKey: 'chartered-accountant',
    themeConfig: {
      mode: 'light',
      primaryColor: '#0f2942',
      accentColor: '#9a6b2f',
      backgroundColor: '#f8f7f4',
      surfaceColor: '#ffffff',
      textColor: '#111827',
      headingFont: 'serif',
      bodyFont: 'sans',
      headingSize: 'lg',
      contentWidth: 'medium',
      sectionSpacing: 'normal',
      borderRadius: 'sm',
      cardStyle: 'bordered',
      imageAspect: 'portrait',
      navStyle: 'top-bar',
      animations: 'subtle',
    },
    sections: [
      { type: PortfolioSectionType.HERO, label: 'Practice Masthead', enabledByDefault: true, variant: 'executive-masthead' },
      { type: PortfolioSectionType.ABOUT, label: 'Practice Overview', enabledByDefault: true, variant: 'fiduciary-brief' },
      { type: PortfolioSectionType.SERVICES, label: 'Practice Areas & Advisory', enabledByDefault: true, variant: 'ledger-grid' },
      { type: PortfolioSectionType.CERTIFICATIONS, label: 'Fellowships & Credentials', enabledByDefault: true, variant: 'credential-cards' },
      { type: PortfolioSectionType.PROJECTS, label: 'Representative Mandates', enabledByDefault: true, variant: 'mandate-ledger' },
      { type: PortfolioSectionType.EXPERIENCE, label: 'Firm & Leadership Track', enabledByDefault: true, variant: 'chronology' },
      { type: PortfolioSectionType.SKILLS, label: 'Regulatory & Technical Domains', enabledByDefault: true, variant: 'matrix' },
      { type: PortfolioSectionType.EDUCATION, label: 'Academic & ICAI Standing', enabledByDefault: true, variant: 'cards' },
      { type: PortfolioSectionType.PUBLICATIONS, label: 'Tax Alerts & Articles', enabledByDefault: true, variant: 'list' },
      { type: PortfolioSectionType.TESTIMONIALS, label: 'Board & Client Endorsements', enabledByDefault: true, variant: 'quotes' },
      { type: PortfolioSectionType.RESUME, label: 'Practice Profile / CV', enabledByDefault: true, variant: 'banner' },
      { type: PortfolioSectionType.CONTACT, label: 'Consultation & Office', enabledByDefault: true, variant: 'letterhead' },
    ],
    presets: [
      {
        name: 'Sovereign Navy',
        theme: {
          mode: 'light',
          backgroundColor: '#f8f7f4',
          surfaceColor: '#ffffff',
          primaryColor: '#0f2942',
          accentColor: '#9a6b2f',
          textColor: '#111827',
        },
      },
      {
        name: 'Boardroom Slate',
        theme: {
          mode: 'dark',
          backgroundColor: '#0b1120',
          surfaceColor: '#131c31',
          primaryColor: '#d4a853',
          accentColor: '#60a5fa',
          textColor: '#f1f5f9',
        },
      },
    ],
  },
];

export async function seedPortfolioTemplates(prisma: PrismaClient): Promise<void> {
  for (const tpl of TEMPLATES) {
    const existing = await prisma.portfolioTemplate.findUnique({
      where: { slug: tpl.slug },
    });
    if (existing) {
      continue;
    }

    const createdTemplate = await prisma.portfolioTemplate.create({
      data: {
        name: tpl.name,
        slug: tpl.slug,
        description: tpl.description,
        category: tpl.category,
        styleTag: tpl.styleTag,
        status: TemplateStatus.PUBLISHED,
        isFeatured: tpl.isFeatured,
      },
    });

    const version = await prisma.portfolioTemplateVersion.create({
      data: {
        templateId: createdTemplate.id,
        version: 1,
        layoutKey: tpl.layoutKey,
        themeConfigJson: tpl.themeConfig as Prisma.InputJsonValue,
        layoutConfigJson: {
          sections: tpl.sections,
          heroVariant: tpl.sections[0]?.variant || 'default',
          projectsLayout:
            tpl.sections.find((s) => s.type === PortfolioSectionType.PROJECTS)
              ?.variant || 'grid',
        } as Prisma.InputJsonValue,
        supportedSections: tpl.sections.map((s) => s.type),
        responsiveConfigJson: {
          mobileNav: 'drawer',
          gridColumnsDesktop: 2,
          gridColumnsTablet: 2,
        } as Prisma.InputJsonValue,
        customizationOptionsJson: {
          allowModeToggle: true,
          allowColorEditing: true,
          allowFontEditing: true,
          allowLayoutSpacing: true,
          allowSectionReordering: true,
          presets: tpl.presets,
        } as Prisma.InputJsonValue,
        changelog: 'Initial release v1',
      },
    });

    await prisma.portfolioTemplate.update({
      where: { id: createdTemplate.id },
      data: { currentVersionId: version.id },
    });
  }
}
