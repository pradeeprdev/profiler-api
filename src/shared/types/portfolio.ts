export enum PortfolioCategory {
  DEVELOPER_PORTFOLIO = 'DEVELOPER_PORTFOLIO',
  SOFTWARE_ENGINEER = 'SOFTWARE_ENGINEER',
  UI_UX_DESIGNER = 'UI_UX_DESIGNER',
  PRODUCT_DESIGNER = 'PRODUCT_DESIGNER',
  FREELANCER = 'FREELANCER',
  CREATIVE_PROFESSIONAL = 'CREATIVE_PROFESSIONAL',
  STUDENT_FRESHER = 'STUDENT_FRESHER',
  EXECUTIVE_PROFESSIONAL = 'EXECUTIVE_PROFESSIONAL',
  MINIMAL_PORTFOLIO = 'MINIMAL_PORTFOLIO',
  CREATIVE_PORTFOLIO = 'CREATIVE_PORTFOLIO',
}

export const PORTFOLIO_CATEGORY_LABELS: Record<PortfolioCategory, string> = {
  [PortfolioCategory.DEVELOPER_PORTFOLIO]: 'Developer Portfolio',
  [PortfolioCategory.SOFTWARE_ENGINEER]: 'Software Engineer',
  [PortfolioCategory.UI_UX_DESIGNER]: 'UI/UX Designer',
  [PortfolioCategory.PRODUCT_DESIGNER]: 'Product Designer',
  [PortfolioCategory.FREELANCER]: 'Freelancer',
  [PortfolioCategory.CREATIVE_PROFESSIONAL]: 'Creative Professional',
  [PortfolioCategory.STUDENT_FRESHER]: 'Student / Fresher',
  [PortfolioCategory.EXECUTIVE_PROFESSIONAL]: 'Executive / Professional',
  [PortfolioCategory.MINIMAL_PORTFOLIO]: 'Minimal Portfolio',
  [PortfolioCategory.CREATIVE_PORTFOLIO]: 'Creative Portfolio',
};

export enum TemplateStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

export enum PortfolioStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
}

export type PortfolioLayoutKey =
  | 'editorial-minimal'
  | 'modern-developer'
  | 'creative-studio'
  | 'swiss-grid'
  | 'dark-premium'
  | 'bento-portfolio'
  | 'personal-brand'
  | 'academic-fresher'
  | 'chartered-accountant';

export enum PortfolioSectionType {
  HERO = 'HERO',
  ABOUT = 'ABOUT',
  EXPERIENCE = 'EXPERIENCE',
  EDUCATION = 'EDUCATION',
  SKILLS = 'SKILLS',
  PROJECTS = 'PROJECTS',
  CERTIFICATIONS = 'CERTIFICATIONS',
  ACHIEVEMENTS = 'ACHIEVEMENTS',
  AWARDS = 'AWARDS',
  TESTIMONIALS = 'TESTIMONIALS',
  SERVICES = 'SERVICES',
  PUBLICATIONS = 'PUBLICATIONS',
  CONTACT = 'CONTACT',
  RESUME = 'RESUME',
}

export interface TemplateThemeConfig {
  mode: 'light' | 'dark';
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  headingFont: 'sans' | 'serif' | 'mono' | 'display';
  bodyFont: 'sans' | 'serif' | 'mono';
  headingSize: 'sm' | 'md' | 'lg' | 'xl';
  contentWidth: 'narrow' | 'medium' | 'wide';
  sectionSpacing: 'compact' | 'normal' | 'airy';
  borderRadius: 'none' | 'sm' | 'md' | 'lg' | 'full';
  cardStyle: 'flat' | 'bordered' | 'elevated' | 'glass';
  imageAspect: 'square' | 'video' | 'portrait' | 'auto';
  navStyle: 'minimal' | 'floating' | 'sidebar' | 'top-bar';
  animations: 'none' | 'subtle' | 'expressive';
}

export interface TemplateSectionConfig {
  type: PortfolioSectionType;
  label: string;
  enabledByDefault: boolean;
  variant: string;
  placeholderTitle?: string;
  placeholderSubtitle?: string;
}

export interface TemplateCustomizationOptions {
  allowModeToggle: boolean;
  allowColorEditing: boolean;
  allowFontEditing: boolean;
  allowLayoutSpacing: boolean;
  allowSectionReordering: boolean;
  presets: Array<{
    name: string;
    theme: Partial<TemplateThemeConfig>;
  }>;
}

export interface PortfolioTemplateVersionDto {
  id: string;
  templateId: string;
  version: number;
  layoutKey: PortfolioLayoutKey;
  themeConfigJson: TemplateThemeConfig;
  layoutConfigJson: {
    sections: TemplateSectionConfig[];
    heroVariant: string;
    projectsLayout: string;
  };
  supportedSections: PortfolioSectionType[];
  responsiveConfigJson: {
    mobileNav: 'drawer' | 'compact';
    gridColumnsDesktop: number;
    gridColumnsTablet: number;
  };
  customizationOptionsJson: TemplateCustomizationOptions;
  changelog: string | null;
  createdAt: string;
}

export interface PortfolioTemplateDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: PortfolioCategory;
  styleTag: string;
  status: TemplateStatus;
  isFeatured: boolean;
  previewImageUrl: string | null;
  desktopPreviewUrl: string | null;
  mobilePreviewUrl: string | null;
  createdById: string | null;
  currentVersionId: string | null;
  currentVersion?: PortfolioTemplateVersionDto | null;
  versions?: PortfolioTemplateVersionDto[];
  usageCount?: number;
  isFavorited?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioSocialLinks {
  github?: string;
  linkedin?: string;
  twitter?: string;
  dribbble?: string;
  behance?: string;
  website?: string;
}

export interface PortfolioExtraItem {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  date?: string;
}

export interface PortfolioExtraSections {
  achievements: PortfolioExtraItem[];
  awards: PortfolioExtraItem[];
  testimonials: Array<{
    id: string;
    quote: string;
    author: string;
    role: string;
  }>;
  services: Array<{
    id: string;
    title: string;
    description: string;
    rate?: string;
  }>;
}

export interface PortfolioSectionDto {
  id: string;
  type: PortfolioSectionType;
  title: string;
  subtitle: string | null;
  variant: string;
  sortOrder: number;
  isVisible: boolean;
}

export interface PortfolioProjectDto {
  id: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  galleryImages: string[];
  technologies: string[];
  liveUrl: string | null;
  githubUrl: string | null;
  role: string | null;
  isFeatured: boolean;
  sortOrder: number;
}

export interface PortfolioExperienceDto {
  id: string;
  company: string;
  designation: string;
  employmentType: string | null;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  description: string | null;
  sortOrder: number;
}

export interface PortfolioEducationDto {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string | null;
  duration: string;
  description: string | null;
  sortOrder: number;
}

export interface PortfolioSkillDto {
  id: string;
  name: string;
  category: string;
  proficiency: number | null;
  displayStyle: 'pill' | 'bar' | 'dot';
  sortOrder: number;
}

export interface PortfolioCertificationDto {
  id: string;
  name: string;
  issuer: string;
  issuedDate: string | null;
  credentialUrl: string | null;
  sortOrder: number;
}

export interface PortfolioPublicationDto {
  id: string;
  title: string;
  publisher: string;
  publishedDate: string | null;
  url: string | null;
  summary: string | null;
  sortOrder: number;
}

export interface PortfolioDto {
  id: string;
  userId: string;
  templateId: string;
  templateVersionId: string;
  title: string;
  slug: string;
  status: PortfolioStatus;
  isPrivate: boolean;
  fullName: string;
  professionalTitle: string;
  shortIntro: string | null;
  aboutMe: string | null;
  profilePhotoUrl: string | null;
  coverImageUrl: string | null;
  location: string | null;
  email: string | null;
  phone: string | null;
  showEmail: boolean;
  showPhone: boolean;
  socialLinksJson: PortfolioSocialLinks;
  resumeDocumentUrl: string | null;
  extraSectionsJson: PortfolioExtraSections;
  seoTitle: string | null;
  seoDescription: string | null;
  ogImageUrl: string | null;
  customDomain: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  template?: PortfolioTemplateDto;
  templateVersion?: PortfolioTemplateVersionDto;
  theme?: TemplateThemeConfig | null;
  sections: PortfolioSectionDto[];
  projects: PortfolioProjectDto[];
  experiences: PortfolioExperienceDto[];
  educations: PortfolioEducationDto[];
  skills: PortfolioSkillDto[];
  certifications: PortfolioCertificationDto[];
  publications: PortfolioPublicationDto[];
}
