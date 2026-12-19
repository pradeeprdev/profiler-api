-- CreateEnum
CREATE TYPE "PortfolioCategory" AS ENUM ('DEVELOPER_PORTFOLIO', 'SOFTWARE_ENGINEER', 'UI_UX_DESIGNER', 'PRODUCT_DESIGNER', 'FREELANCER', 'CREATIVE_PROFESSIONAL', 'STUDENT_FRESHER', 'EXECUTIVE_PROFESSIONAL', 'MINIMAL_PORTFOLIO', 'CREATIVE_PORTFOLIO');

-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PortfolioStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "PortfolioSectionType" AS ENUM ('HERO', 'ABOUT', 'EXPERIENCE', 'EDUCATION', 'SKILLS', 'PROJECTS', 'CERTIFICATIONS', 'ACHIEVEMENTS', 'AWARDS', 'TESTIMONIALS', 'SERVICES', 'PUBLICATIONS', 'CONTACT', 'RESUME');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "FilePurpose" ADD VALUE 'PORTFOLIO_MEDIA';
ALTER TYPE "FilePurpose" ADD VALUE 'TEMPLATE_PREVIEW';

-- AlterEnum
ALTER TYPE "PermissionModule" ADD VALUE 'PORTFOLIO_TEMPLATES';

-- CreateTable
CREATE TABLE "PortfolioTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "PortfolioCategory" NOT NULL,
    "styleTag" TEXT NOT NULL DEFAULT 'Modern',
    "status" "TemplateStatus" NOT NULL DEFAULT 'DRAFT',
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "previewImageUrl" TEXT,
    "desktopPreviewUrl" TEXT,
    "mobilePreviewUrl" TEXT,
    "createdById" TEXT,
    "currentVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioTemplateVersion" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "layoutKey" TEXT NOT NULL,
    "themeConfigJson" JSONB NOT NULL,
    "layoutConfigJson" JSONB NOT NULL,
    "supportedSections" "PortfolioSectionType"[],
    "responsiveConfigJson" JSONB NOT NULL,
    "customizationOptionsJson" JSONB NOT NULL,
    "changelog" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortfolioTemplateVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserFavoriteTemplate" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserFavoriteTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Portfolio" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "templateVersionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "PortfolioStatus" NOT NULL DEFAULT 'DRAFT',
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "fullName" TEXT NOT NULL,
    "professionalTitle" TEXT NOT NULL DEFAULT '',
    "shortIntro" TEXT,
    "aboutMe" TEXT,
    "profilePhotoUrl" TEXT,
    "coverImageUrl" TEXT,
    "location" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "showEmail" BOOLEAN NOT NULL DEFAULT true,
    "showPhone" BOOLEAN NOT NULL DEFAULT false,
    "socialLinksJson" JSONB NOT NULL DEFAULT '{}',
    "resumeDocumentUrl" TEXT,
    "extraSectionsJson" JSONB NOT NULL DEFAULT '{"achievements":[],"awards":[],"testimonials":[],"services":[]}',
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "ogImageUrl" TEXT,
    "customDomain" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Portfolio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioTheme" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'light',
    "primaryColor" TEXT NOT NULL DEFAULT '#111827',
    "accentColor" TEXT NOT NULL DEFAULT '#4f46e5',
    "backgroundColor" TEXT NOT NULL DEFAULT '#ffffff',
    "surfaceColor" TEXT NOT NULL DEFAULT '#f8fafc',
    "textColor" TEXT NOT NULL DEFAULT '#0f172a',
    "headingFont" TEXT NOT NULL DEFAULT 'sans',
    "bodyFont" TEXT NOT NULL DEFAULT 'sans',
    "headingSize" TEXT NOT NULL DEFAULT 'lg',
    "contentWidth" TEXT NOT NULL DEFAULT 'medium',
    "sectionSpacing" TEXT NOT NULL DEFAULT 'normal',
    "borderRadius" TEXT NOT NULL DEFAULT 'md',
    "cardStyle" TEXT NOT NULL DEFAULT 'bordered',
    "imageAspect" TEXT NOT NULL DEFAULT 'video',
    "navStyle" TEXT NOT NULL DEFAULT 'minimal',
    "animations" TEXT NOT NULL DEFAULT 'subtle',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioTheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioSection" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "type" "PortfolioSectionType" NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "variant" TEXT NOT NULL DEFAULT 'default',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "configJson" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioProject" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "coverImageUrl" TEXT,
    "galleryImages" JSONB NOT NULL DEFAULT '[]',
    "technologies" JSONB NOT NULL DEFAULT '[]',
    "liveUrl" TEXT,
    "githubUrl" TEXT,
    "role" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioExperience" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "employmentType" TEXT,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PortfolioExperience_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioEducation" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "institution" TEXT NOT NULL,
    "degree" TEXT NOT NULL,
    "fieldOfStudy" TEXT,
    "duration" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PortfolioEducation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioSkill" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Core',
    "proficiency" INTEGER,
    "displayStyle" TEXT NOT NULL DEFAULT 'pill',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PortfolioSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioCertification" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "issuedDate" TEXT,
    "credentialUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PortfolioCertification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioPublication" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "publishedDate" TEXT,
    "url" TEXT,
    "summary" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PortfolioPublication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioTemplate_slug_key" ON "PortfolioTemplate"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioTemplate_currentVersionId_key" ON "PortfolioTemplate"("currentVersionId");

-- CreateIndex
CREATE INDEX "PortfolioTemplate_status_category_idx" ON "PortfolioTemplate"("status", "category");

-- CreateIndex
CREATE INDEX "PortfolioTemplate_status_isFeatured_idx" ON "PortfolioTemplate"("status", "isFeatured");

-- CreateIndex
CREATE INDEX "PortfolioTemplateVersion_templateId_idx" ON "PortfolioTemplateVersion"("templateId");

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioTemplateVersion_templateId_version_key" ON "PortfolioTemplateVersion"("templateId", "version");

-- CreateIndex
CREATE INDEX "UserFavoriteTemplate_userId_idx" ON "UserFavoriteTemplate"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserFavoriteTemplate_userId_templateId_key" ON "UserFavoriteTemplate"("userId", "templateId");

-- CreateIndex
CREATE UNIQUE INDEX "Portfolio_slug_key" ON "Portfolio"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Portfolio_customDomain_key" ON "Portfolio"("customDomain");

-- CreateIndex
CREATE INDEX "Portfolio_userId_updatedAt_idx" ON "Portfolio"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "Portfolio_status_isPrivate_idx" ON "Portfolio"("status", "isPrivate");

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioTheme_portfolioId_key" ON "PortfolioTheme"("portfolioId");

-- CreateIndex
CREATE INDEX "PortfolioSection_portfolioId_sortOrder_idx" ON "PortfolioSection"("portfolioId", "sortOrder");

-- CreateIndex
CREATE INDEX "PortfolioProject_portfolioId_sortOrder_idx" ON "PortfolioProject"("portfolioId", "sortOrder");

-- CreateIndex
CREATE INDEX "PortfolioExperience_portfolioId_sortOrder_idx" ON "PortfolioExperience"("portfolioId", "sortOrder");

-- CreateIndex
CREATE INDEX "PortfolioEducation_portfolioId_sortOrder_idx" ON "PortfolioEducation"("portfolioId", "sortOrder");

-- CreateIndex
CREATE INDEX "PortfolioSkill_portfolioId_sortOrder_idx" ON "PortfolioSkill"("portfolioId", "sortOrder");

-- CreateIndex
CREATE INDEX "PortfolioCertification_portfolioId_sortOrder_idx" ON "PortfolioCertification"("portfolioId", "sortOrder");

-- CreateIndex
CREATE INDEX "PortfolioPublication_portfolioId_sortOrder_idx" ON "PortfolioPublication"("portfolioId", "sortOrder");

-- AddForeignKey
ALTER TABLE "PortfolioTemplate" ADD CONSTRAINT "PortfolioTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioTemplate" ADD CONSTRAINT "PortfolioTemplate_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "PortfolioTemplateVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioTemplateVersion" ADD CONSTRAINT "PortfolioTemplateVersion_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PortfolioTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFavoriteTemplate" ADD CONSTRAINT "UserFavoriteTemplate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFavoriteTemplate" ADD CONSTRAINT "UserFavoriteTemplate_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PortfolioTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Portfolio" ADD CONSTRAINT "Portfolio_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Portfolio" ADD CONSTRAINT "Portfolio_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PortfolioTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Portfolio" ADD CONSTRAINT "Portfolio_templateVersionId_fkey" FOREIGN KEY ("templateVersionId") REFERENCES "PortfolioTemplateVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioTheme" ADD CONSTRAINT "PortfolioTheme_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioSection" ADD CONSTRAINT "PortfolioSection_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioProject" ADD CONSTRAINT "PortfolioProject_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioExperience" ADD CONSTRAINT "PortfolioExperience_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioEducation" ADD CONSTRAINT "PortfolioEducation_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioSkill" ADD CONSTRAINT "PortfolioSkill_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioCertification" ADD CONSTRAINT "PortfolioCertification_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioPublication" ADD CONSTRAINT "PortfolioPublication_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

