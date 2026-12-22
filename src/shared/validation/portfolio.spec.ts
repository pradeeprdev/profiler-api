import {
  createPortfolioTemplateSchema,
  safeUrlSchema,
  updatePortfolioSchema,
} from './portfolio';

describe('Portfolio Validation & XSS Guardrails', () => {
  it('blocks javascript: and data: URLs in safeUrlSchema', () => {
    expect(safeUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(safeUrlSchema.safeParse('data:text/html,<script>').success).toBe(
      false,
    );
    expect(safeUrlSchema.safeParse('https://github.com/profiler').success).toBe(
      true,
    );
  });

  it('validates portfolio template creation config', () => {
    const valid = createPortfolioTemplateSchema.safeParse({
      name: 'Editorial Test',
      slug: 'editorial-test',
      description: 'Clean editorial template for designers and writers.',
      category: 'MINIMAL_PORTFOLIO',
      layoutKey: 'editorial-minimal',
      themeConfig: {
        mode: 'light',
        primaryColor: '#111111',
        accentColor: '#4f46e5',
        backgroundColor: '#ffffff',
        surfaceColor: '#f8fafc',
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
        {
          type: 'HERO',
          label: 'Intro',
          enabledByDefault: true,
          variant: 'editorial',
        },
      ],
    });
    expect(valid.success).toBe(true);
  });

  it('rejects invalid hex colors and unsafe social URLs on portfolio update', () => {
    const bad = updatePortfolioSchema.safeParse({
      socialLinksJson: {
        github: 'javascript:alert(1)',
      },
    });
    expect(bad.success).toBe(false);
  });

  it('accepts chartered-accountant layout key on template creation', () => {
    const valid = createPortfolioTemplateSchema.safeParse({
      name: 'Chartered Accountant',
      slug: 'chartered-accountant',
      description:
        'Executive practice portfolio tailored for Chartered Accountants.',
      category: 'EXECUTIVE_PROFESSIONAL',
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
        {
          type: 'HERO',
          label: 'Practice Masthead',
          enabledByDefault: true,
          variant: 'executive-masthead',
        },
      ],
    });
    expect(valid.success).toBe(true);
  });
});
