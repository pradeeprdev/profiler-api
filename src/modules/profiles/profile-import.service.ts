import { BadRequestException, Injectable } from '@nestjs/common';
import * as cheerio from 'cheerio';
import * as dns from 'node:dns/promises';
import * as net from 'node:net';
import * as mammoth from 'mammoth';
import { MAX_RESUME_IMPORT_BYTES } from '../../shared/validation';

// pdf-parse v1 exports a callable function via CommonJS
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse') as (
  dataBuffer: Buffer,
) => Promise<{ text: string }>;

export interface ExtractedProfileDraft {
  sourceType: 'file' | 'text' | 'url';
  sourceSummary: string;
  fullName?: string;
  headline?: string | null;
  bio?: string | null;
  location?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  socialLinks: {
    github?: string;
    linkedin?: string;
    twitter?: string;
    website?: string;
  };
  skills: string[];
  experiences: Array<{
    organization: string;
    title: string;
    location?: string | null;
    startDate: string;
    endDate?: string | null;
    isCurrent?: boolean;
    description?: string | null;
  }>;
  educations: Array<{
    institution: string;
    degree: string;
    fieldOfStudy?: string | null;
    startYear: number;
    endYear?: number | null;
    description?: string | null;
  }>;
  projects: Array<{
    title: string;
    description: string;
    role?: string | null;
    technologies: string[];
    liveUrl?: string | null;
    githubUrl?: string | null;
  }>;
  certifications: Array<{
    name: string;
    issuer: string;
    issuedDate?: string | null;
    credentialUrl?: string | null;
  }>;
  rawTextPreview: string;
}

type SectionKey =
  | 'SUMMARY'
  | 'EXPERIENCE'
  | 'PROJECTS'
  | 'EDUCATION'
  | 'SKILLS'
  | 'CERTIFICATIONS'
  | 'IGNORE';

const MAX_HTML_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 8000;

@Injectable()
export class ProfileImportService {
  async extractFromInput(input: {
    sourceType: 'file' | 'text' | 'url';
    text?: string;
    url?: string;
    filename?: string;
    contentType?: string;
    dataBase64?: string;
  }): Promise<ExtractedProfileDraft> {
    if (input.sourceType === 'text') {
      const raw = (input.text || '').trim();
      if (raw.length < 20) {
        throw new BadRequestException(
          'Please paste at least 20 characters of resume or profile content.',
        );
      }
      const normalized = this.looksLikeLatex(raw) ? this.latexToPlainText(raw) : raw;
      return this.parseStructuredText(normalized, 'text', 'Pasted text');
    }

    if (input.sourceType === 'file') {
      if (!input.dataBase64 || !input.filename) {
        throw new BadRequestException('Uploaded resume file data is missing.');
      }
      const text = await this.extractTextFromFile(
        input.filename,
        input.contentType || '',
        input.dataBase64,
      );
      if (text.trim().length < 20) {
        throw new BadRequestException(
          'Could not extract readable text from the uploaded file. Please try another file or paste the text directly.',
        );
      }
      return this.parseStructuredText(
        text,
        'file',
        `File: ${input.filename}`,
      );
    }

    if (!input.url) {
      throw new BadRequestException('Please provide a valid website URL.');
    }
    const { text, metadata } = await this.scrapePublicWebsite(input.url);
    return this.parseStructuredText(
      text,
      'url',
      `Website: ${metadata.finalUrl}`,
      metadata,
    );
  }

  /**
   * Validates that a target URL is public HTTP/HTTPS and resolves only to public IPs (anti-SSRF).
   */
  async assertSafePublicUrl(rawUrl: string): Promise<URL> {
    let parsed: URL;
    try {
      const withProto = /^https?:\/\//i.test(rawUrl.trim())
        ? rawUrl.trim()
        : `https://${rawUrl.trim()}`;
      parsed = new URL(withProto);
    } catch {
      throw new BadRequestException('Invalid URL format.');
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestException('Only http:// and https:// URLs are allowed.');
    }
    if (parsed.username || parsed.password) {
      throw new BadRequestException('Credentials inside URLs are not permitted.');
    }

    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      throw new BadRequestException('Private or local hostnames cannot be scraped.');
    }

    if (net.isIP(host)) {
      if (this.isDisallowedIp(host)) {
        throw new BadRequestException('Private or loopback IP addresses are blocked.');
      }
      return parsed;
    }

    let records: Array<{ address: string; family: number }>;
    try {
      records = await dns.lookup(host, { all: true });
    } catch {
      throw new BadRequestException(`Could not resolve hostname: ${host}`);
    }
    if (!records.length || records.some((r) => this.isDisallowedIp(r.address))) {
      throw new BadRequestException(
        'Target hostname resolved to a disallowed private network address.',
      );
    }

    return parsed;
  }

  private isDisallowedIp(ip: string): boolean {
    const clean = ip.toLowerCase().replace(/^::ffff:/, '');
    if (net.isIPv4(clean)) {
      const parts = clean.split('.').map(Number);
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a >= 224) return true;
      return false;
    }
    if (net.isIPv6(ip)) {
      const lower = ip.toLowerCase();
      return (
        lower === '::' ||
        lower === '::1' ||
        lower.startsWith('fe80:') ||
        lower.startsWith('fc') ||
        lower.startsWith('fd')
      );
    }
    return true;
  }

  async scrapePublicWebsite(rawUrl: string): Promise<{
    text: string;
    metadata: {
      finalUrl: string;
      title?: string;
      description?: string;
      name?: string;
      headline?: string;
      email?: string;
      phone?: string;
      location?: string;
      links: string[];
      knowsAbout: string[];
    };
  }> {
    let currentUrl = await this.assertSafePublicUrl(rawUrl);
    let response: Response | null = null;

    for (let hop = 0; hop < 4; hop++) {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          'User-Agent': 'ProfilerPortfolioImporter/1.0 (+https://profiler.app)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        const nextRaw = new URL(
          response.headers.get('location')!,
          currentUrl,
        ).toString();
        currentUrl = await this.assertSafePublicUrl(nextRaw);
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      throw new BadRequestException(
        `Unable to fetch URL (HTTP ${response?.status ?? 'error'}).`,
      );
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml') &&
      !contentType.includes('text/plain')
    ) {
      throw new BadRequestException(
        `Unsupported website content type (${contentType}). Provide a webpage URL.`,
      );
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const html = buffer.subarray(0, MAX_HTML_BYTES).toString('utf8');

    if (contentType.includes('text/plain')) {
      return {
        text: html,
        metadata: {
          finalUrl: currentUrl.toString(),
          links: [],
          knowsAbout: [],
        },
      };
    }

    return this.parseHtmlDocument(html, currentUrl.toString());
  }

  parseHtmlDocument(
    html: string,
    finalUrl: string,
  ): {
    text: string;
    metadata: {
      finalUrl: string;
      title?: string;
      description?: string;
      name?: string;
      headline?: string;
      email?: string;
      phone?: string;
      location?: string;
      links: string[];
      knowsAbout: string[];
    };
  } {
    const $ = cheerio.load(html);
    const links: string[] = [];
    let email: string | undefined;
    let phone: string | undefined;

    $('a[href]').each((_, el) => {
      const href = ($(el).attr('href') || '').trim();
      if (!href) return;
      if (href.startsWith('mailto:')) {
        email = email || href.replace(/^mailto:/i, '').split('?')[0].trim();
      } else if (href.startsWith('tel:')) {
        phone = phone || href.replace(/^tel:/i, '').trim();
      } else if (/^https?:\/\//i.test(href)) {
        links.push(href);
      }
    });

    const pageTitle = $('title').first().text().trim() || undefined;
    const metaDesc =
      $('meta[name="description"]').attr('content')?.trim() ||
      $('meta[property="og:description"]').attr('content')?.trim() ||
      undefined;
    const ogTitle = $('meta[property="og:title"]').attr('content')?.trim();

    let ldName: string | undefined;
    let ldJobTitle: string | undefined;
    let ldDesc: string | undefined;
    let ldLocation: string | undefined;
    const knowsAbout: string[] = [];

    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const parsed = JSON.parse($(el).text()) as Record<string, unknown>;
        const nodes = Array.isArray(parsed['@graph'])
          ? (parsed['@graph'] as Array<Record<string, unknown>>)
          : [parsed];
        for (const node of nodes) {
          const type = String(node['@type'] || '').toLowerCase();
          if (type.includes('person') || type.includes('profilepage')) {
            if (typeof node.name === 'string') ldName = ldName || node.name;
            if (typeof node.jobTitle === 'string')
              ldJobTitle = ldJobTitle || node.jobTitle;
            if (typeof node.description === 'string')
              ldDesc = ldDesc || node.description;
            if (typeof node.email === 'string') email = email || node.email;
            if (Array.isArray(node.sameAs)) {
              for (const s of node.sameAs) {
                if (typeof s === 'string' && /^https?:\/\//i.test(s)) {
                  links.push(s);
                }
              }
            }
            if (Array.isArray(node.knowsAbout)) {
              for (const k of node.knowsAbout) {
                if (typeof k === 'string') knowsAbout.push(k);
              }
            }
            const addr = node.address as Record<string, unknown> | undefined;
            if (addr && typeof addr.addressLocality === 'string') {
              ldLocation = ldLocation || addr.addressLocality;
            }
          }
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    });

    $('script, style, noscript, svg, template').remove();

    const lines: string[] = [];
    $('h1, h2, h3, h4, p, li, dt, dd, blockquote').each((_, el) => {
      const txt = $(el).text().replace(/\s+/g, ' ').trim();
      if (txt.length > 1) {
        lines.push(txt);
      }
    });

    const bodyText =
      lines.length > 0
        ? lines.join('\n')
        : $('body').text().replace(/\s+/g, ' ').trim();

    const h1Text = $('h1').first().text().replace(/\s+/g, ' ').trim();
    const cleanedTitleName = (ogTitle || pageTitle || '')
      .split(/\s*[|\-–—]\s*/)[0]
      ?.trim();

    return {
      text: bodyText,
      metadata: {
        finalUrl,
        title: pageTitle,
        description: ldDesc || metaDesc,
        name: ldName || (h1Text && h1Text.length <= 60 ? h1Text : cleanedTitleName),
        headline: ldJobTitle,
        email,
        phone,
        location: ldLocation,
        links: Array.from(new Set(links)),
        knowsAbout: Array.from(new Set(knowsAbout)),
      },
    };
  }

  private async extractTextFromFile(
    filename: string,
    contentType: string,
    dataBase64: string,
  ): Promise<string> {
    const cleanBase64 = dataBase64.includes(',')
      ? dataBase64.split(',').slice(1).join(',')
      : dataBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_RESUME_IMPORT_BYTES) {
      throw new BadRequestException('File must be between 1 byte and 5 MB.');
    }

    const lowerName = filename.toLowerCase();
    const lowerType = contentType.toLowerCase();

    if (lowerName.endsWith('.pdf') || lowerType === 'application/pdf') {
      const parsed = await pdfParse(buffer);
      return parsed.text || '';
    }

    if (
      lowerName.endsWith('.docx') ||
      lowerType ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const parsed = await mammoth.extractRawText({ buffer });
      return parsed.value || '';
    }

    if (
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      lowerName.endsWith('.tex') ||
      lowerType.startsWith('text/')
    ) {
      const text = buffer.toString('utf8');
      return lowerName.endsWith('.tex') || this.looksLikeLatex(text)
        ? this.latexToPlainText(text)
        : text;
    }

    throw new BadRequestException(
      'Unsupported file format. Please upload PDF, DOCX, TXT, MD, or TEX.',
    );
  }

  looksLikeLatex(text: string): boolean {
    return /\\(documentclass|begin\{document\}|namesection|runsubsection|section\{)/i.test(
      text,
    );
  }

  latexToPlainText(tex: string): string {
    let out = tex;

    // Extract \namesection{First}{Last}{Contact}
    out = out.replace(
      /\\namesection\{([^}]*)\}\{([^}]*)\}\{([\s\S]*?)\}/g,
      (_, f: string, l: string, c: string) => `\n${f.trim()} ${l.trim()}\n${c}\n`,
    );

    // Extract \href{url}{label} -> label (url)
    out = out.replace(
      /\\href\{([^}]*)\}\{(?:\\textcolor\{[^}]*\}\{)?([^}]*)\}?\}/g,
      (_, url: string, label: string) => `${label.trim()} (${url.trim()})`,
    );

    out = out.replace(/\\section\*?\{([^}]*)\}/g, '\n$1\n');
    out = out.replace(/\\subsection\*?\{([^}]*)\}/g, '\n$1\n');
    out = out.replace(
      /\\runsubsection\{([^}]*)\}\s*\\descript\{([^}]*)\}/g,
      (_, org: string, role: string) => `\n${org.trim()} ${role.trim()}\n`,
    );
    out = out.replace(/\\runsubsection\{([^}]*)\}/g, '\n$1 ');
    out = out.replace(/\\descript\{([^}]*)\}/g, '$1\n');
    out = out.replace(/\\location\{([^}]*)\}/g, '$1\n');
    out = out.replace(/\\textbf\{([^}]*)\}/g, '$1');
    out = out.replace(/\\textbullet\{\}/g, ' • ');
    out = out.replace(/\\item\s+/g, '• ');
    out = out.replace(/\\\\/g, '\n');
    out = out.replace(
      /\\(begin|end)\{[^}]*\}|\\(usepackage|pagestyle|fancyhf|renewcommand|vspace|sectionsep|hfill|bf)\b[^\n]*/g,
      ' ',
    );
    out = out.replace(/[{}]/g, '');
    out = out.replace(/\\([&%$#_])/g, '$1');
    return out;
  }

  parseStructuredText(
    rawText: string,
    sourceType: 'file' | 'text' | 'url',
    sourceSummary: string,
    urlMeta?: {
      finalUrl?: string;
      description?: string;
      name?: string;
      headline?: string;
      email?: string;
      phone?: string;
      location?: string;
      links?: string[];
      knowsAbout?: string[];
    },
  ): ExtractedProfileDraft {
    const normalizedLines = rawText
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l.length > 0);

    const flatText = normalizedLines.join('\n');

    // Extract email, phone, and URLs
    const emailMatch = flatText.match(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
    );
    const phoneMatch = flatText.match(
      /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{3,5}/,
    );

    const allUrls = Array.from(
      new Set([
        ...(flatText.match(/https?:\/\/[^\s)>"',]+/g) || []),
        ...(urlMeta?.links || []),
      ]),
    );

    const github = allUrls.find((u) => /github\.com/i.test(u));
    const linkedin = allUrls.find((u) => /linkedin\.com/i.test(u));
    const twitter = allUrls.find((u) => /(twitter\.com|x\.com)/i.test(u));
    const website =
      urlMeta?.finalUrl ||
      allUrls.find(
        (u) =>
          !/github\.com|linkedin\.com|twitter\.com|x\.com|leetcode\.com|geeksforgeeks\.org/i.test(
            u,
          ),
      ) ||
      null;

    // Split into logical sections
    const sections: Record<SectionKey, string[]> = {
      SUMMARY: [],
      EXPERIENCE: [],
      PROJECTS: [],
      EDUCATION: [],
      SKILLS: [],
      CERTIFICATIONS: [],
      IGNORE: [],
    };
    const preamble: string[] = [];
    let currentSection: SectionKey | null = null;

    for (const line of normalizedLines) {
      const detected = this.detectSectionHeading(line);
      if (detected) {
        currentSection = detected;
        continue;
      }
      if (!currentSection) {
        preamble.push(line);
      } else {
        sections[currentSection].push(line);
      }
    }

    // Determine fullName & headline
    const candidateNameLine = preamble.find(
      (l) =>
        !/@|http|^\+?\d|\|/i.test(l) &&
        l.split(' ').length >= 2 &&
        l.split(' ').length <= 5 &&
        l.length <= 55,
    );
    const fullName = urlMeta?.name || candidateNameLine;

    const summaryText =
      sections.SUMMARY.join(' ') || urlMeta?.description || null;

    const parsedExperiences = this.parseExperiences(sections.EXPERIENCE);
    const parsedProjects = this.parseProjects(sections.PROJECTS);
    const parsedEducations = this.parseEducations(sections.EDUCATION);
    const parsedSkills = this.parseSkills(
      sections.SKILLS,
      urlMeta?.knowsAbout || [],
      flatText,
    );
    const parsedCerts = this.parseCertifications(sections.CERTIFICATIONS);

    const inferredHeadline =
      urlMeta?.headline ||
      parsedExperiences[0]?.title ||
      preamble.find(
        (l) =>
          l !== fullName &&
          !/@|http|\+?\d{5}/.test(l) &&
          l.length >= 6 &&
          l.length <= 120,
      ) ||
      null;

    const inferredLocation =
      urlMeta?.location ||
      parsedExperiences.find((e) => e.location)?.location ||
      null;

    return {
      sourceType,
      sourceSummary,
      fullName,
      headline: inferredHeadline,
      bio: summaryText ? summaryText.slice(0, 1500) : null,
      location: inferredLocation,
      email: urlMeta?.email || emailMatch?.[0] || null,
      phone: urlMeta?.phone || phoneMatch?.[0]?.trim() || null,
      website,
      socialLinks: {
        ...(github ? { github } : {}),
        ...(linkedin ? { linkedin } : {}),
        ...(twitter ? { twitter } : {}),
        ...(website ? { website } : {}),
      },
      skills: parsedSkills,
      experiences: parsedExperiences,
      educations: parsedEducations,
      projects: parsedProjects,
      certifications: parsedCerts,
      rawTextPreview: flatText.slice(0, 1200),
    };
  }

  private detectSectionHeading(line: string): SectionKey | null {
    const clean = line
      .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
      .toUpperCase()
      .trim();
    if (!clean || clean.length > 42 || line.includes('•')) return null;

    if (/^(SUMMARY|ABOUT|ABOUT ME|PROFILE|OBJECTIVE|EXECUTIVE SUMMARY)$/.test(clean)) {
      return 'SUMMARY';
    }
    if (
      /^(EXPERIENCE|WORK EXPERIENCE|PROFESSIONAL EXPERIENCE|EMPLOYMENT|CAREER|INTERNSHIPS)$/.test(
        clean,
      )
    ) {
      return 'EXPERIENCE';
    }
    if (
      /^(PROJECTS|SELECTED PROJECTS|KEY PROJECTS|PORTFOLIO|CASE STUDIES|MANDATES)$/.test(
        clean,
      )
    ) {
      return 'PROJECTS';
    }
    if (/^(EDUCATION|ACADEMIC|QUALIFICATIONS|ACADEMIC BACKGROUND)$/.test(clean)) {
      return 'EDUCATION';
    }
    if (
      /^(SKILLS|TECHNICAL SKILLS|CORE COMPETENCIES|TECH STACK|TECHNOLOGIES|PRACTICE AREAS)$/.test(
        clean,
      )
    ) {
      return 'SKILLS';
    }
    if (
      /^(CERTIFICATIONS|CERTIFICATES|LICENSES|CREDENTIALS|FELLOWSHIPS|AWARDS|HONORS)$/.test(
        clean,
      )
    ) {
      return 'CERTIFICATIONS';
    }
    if (/^(SOFT SKILLS|CODING PROFILES|LANGUAGES|INTERESTS|HOBBIES|REFERENCES)$/.test(clean)) {
      return 'IGNORE';
    }
    return null;
  }

  private parseSkills(
    skillLines: string[],
    knowsAbout: string[],
    fullText: string,
  ): string[] {
    const collected = new Set<string>(knowsAbout);

    for (const line of skillLines) {
      const stripped = line.replace(/^[A-Za-z &/+]+:\s*/, '');
      // Skip pure category headers like "Front-End" without delimiters
      if (
        !stripped.includes('•') &&
        !stripped.includes(',') &&
        !stripped.includes('|') &&
        stripped.split(' ').length <= 3 &&
        /^(Front-End|Back-End|Databases|Languages|Cloud & DevOps|Testing & Integrations|Engineering Skills)$/i.test(
          stripped,
        )
      ) {
        continue;
      }
      const tokens = stripped.split(/[•,|·/]+/);
      for (const tok of tokens) {
        const clean = tok.trim();
        if (clean.length >= 2 && clean.length <= 45) {
          collected.add(clean);
        }
      }
    }

    // Fallback scan for well-known technical/finance keywords when no SKILLS header was found (common on websites)
    if (collected.size === 0) {
      const knownTerms = [
        'TypeScript',
        'JavaScript',
        'React',
        'Next.js',
        'Node.js',
        'NestJS',
        'Python',
        'FastAPI',
        'PostgreSQL',
        'MongoDB',
        'Supabase',
        'Docker',
        'AWS',
        'Tailwind CSS',
        'GraphQL',
        'Prisma',
        'Ind AS',
        'IFRS',
        'Statutory Audit',
        'Direct Tax',
        'GST',
        'Transfer Pricing',
        'FEMA',
      ];
      for (const term of knownTerms) {
        if (new RegExp(`\\b${term.replace('.', '\\.')}\\b`, 'i').test(fullText)) {
          collected.add(term);
        }
      }
    }

    return Array.from(collected).slice(0, 40);
  }

  private parseExperiences(lines: string[]) {
    const items: ExtractedProfileDraft['experiences'] = [];
    const dateRangeRegex =
      /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4})\s*[-–—]{1,2}\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4}|Present|Current)/i;

    let current: ExtractedProfileDraft['experiences'][number] | null = null;
    const bullets: string[] = [];
    let lastStandaloneLine = '';

    const flush = () => {
      if (current) {
        current.description = bullets.join(' ').slice(0, 1800) || null;
        items.push(current);
        bullets.length = 0;
        current = null;
      }
    };

    for (const line of lines) {
      const isBullet = /^[•\-*]/.test(line);
      if (!isBullet && line.includes('|') && !dateRangeRegex.test(line)) {
        flush();
        const [rawOrg, rawRole] = line.split('|').map((s) => s.trim());
        const org = rawOrg || lastStandaloneLine || 'Organization';
        lastStandaloneLine = '';
        current = {
          organization: org,
          title: rawRole || 'Team Member',
          startDate: '2024',
          isCurrent: false,
        };
        continue;
      }

      const dateMatch = line.match(dateRangeRegex);
      if (!isBullet && dateMatch) {
        const [, startDate, endRaw] = dateMatch;
        const isCurrent = /present|current/i.test(endRaw);
        const remainder = line
          .replace(dateMatch[0], '')
          .replace(/^[\s|]+|[\s|]+$/g, '')
          .trim();

        if (current && current.startDate === '2024' && bullets.length === 0) {
          current.startDate = startDate;
          current.endDate = isCurrent ? null : endRaw;
          current.isCurrent = isCurrent;
          if (remainder && !current.location) {
            current.location = remainder.slice(0, 80);
          }
        } else {
          flush();
          const parts = remainder.split(/[|—–-]/).map((s) => s.trim()).filter(Boolean);
          current = {
            title: parts[0] || 'Role',
            organization: parts[1] || 'Company',
            startDate,
            endDate: isCurrent ? null : endRaw,
            isCurrent,
          };
        }
        continue;
      }

      if (current) {
        bullets.push(line.replace(/^[•\-*]\s*/, '').trim());
      } else if (!isBullet && line.length <= 80) {
        lastStandaloneLine = line;
      }
    }
    flush();

    return items.slice(0, 15);
  }

  private parseProjects(lines: string[]) {
    const items: ExtractedProfileDraft['projects'] = [];
    let current: ExtractedProfileDraft['projects'][number] | null = null;
    const bullets: string[] = [];

    const flush = () => {
      if (current) {
        current.description =
          bullets.join(' ').slice(0, 2000) || current.description || current.title;
        items.push(current);
        bullets.length = 0;
        current = null;
      }
    };

    for (const line of lines) {
      const isBullet = /^[•\-*]/.test(line);
      const urlMatch = line.match(/https?:\/\/[^\s)]+/);

      if (
        !isBullet &&
        line.includes('|') &&
        !/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4})/i.test(line)
      ) {
        flush();
        const [title, role] = line.split('|').map((s) => s.trim());
        current = {
          title: title || 'Project',
          role: role || null,
          description: '',
          technologies: [],
        };
        continue;
      }

      if (current && urlMatch) {
        if (/github\.com/i.test(urlMatch[0])) {
          current.githubUrl = urlMatch[0];
        } else {
          current.liveUrl = urlMatch[0];
        }
        continue;
      }

      if (current) {
        const clean = line.replace(/^[•\-*]\s*/, '').trim();
        if (!/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4})/i.test(clean)) {
          bullets.push(clean);
        }
      }
    }
    flush();

    return items.slice(0, 15);
  }

  private parseEducations(lines: string[]) {
    const items: ExtractedProfileDraft['educations'] = [];
    const degreeRegex =
      /\b(B\.?Tech|M\.?Tech|B\.?E|B\.?Sc|M\.?Sc|B\.?Com|M\.?Com|MBA|BBA|BCA|MCA|Ph\.?D|Bachelor|Master|Chartered Accountant|CA Final|FCA|ACA|Diploma)\b/i;
    const yearMatches = (txt: string) =>
      Array.from(txt.matchAll(/\b(19\d{2}|20\d{2})\b/g)).map((m) => Number(m[1]));

    let currentInst = '';
    let currentDeg = '';
    let years: number[] = [];
    const extra: string[] = [];

    const flush = () => {
      if (currentInst || currentDeg) {
        const startYear = years[0] || 2020;
        const endYear = years[1] || years[0] || null;
        items.push({
          institution: currentInst || 'University / Institute',
          degree: currentDeg || 'Degree',
          startYear,
          endYear,
          description: extra.join(' · ').slice(0, 500) || null,
        });
      }
      currentInst = '';
      currentDeg = '';
      years = [];
      extra.length = 0;
    };

    for (const line of lines) {
      const lineYears = yearMatches(line);
      if (degreeRegex.test(line) && !currentDeg) {
        currentDeg = line.slice(0, 150);
        if (lineYears.length) years.push(...lineYears);
      } else if (!currentInst && !/^(CGPA|GPA|Grade|Percentage)/i.test(line)) {
        currentInst = line.slice(0, 150);
        if (lineYears.length) years.push(...lineYears);
      } else if (lineYears.length && years.length === 0) {
        years.push(...lineYears);
      } else if (/CGPA|GPA|Honors|Rank|Distinction|First Class/i.test(line)) {
        extra.push(line);
      } else if (currentInst && currentDeg) {
        flush();
        currentInst = line.slice(0, 150);
      }
    }
    flush();

    return items.slice(0, 8);
  }

  private parseCertifications(lines: string[]) {
    const items: ExtractedProfileDraft['certifications'] = [];
    for (const line of lines) {
      const clean = line.replace(/^[•\-*]\s*/, '').trim();
      if (clean.length < 3) continue;
      const [name, issuer] = clean.split(/\s*[—–\-|]\s*/);
      items.push({
        name: (name || clean).slice(0, 150),
        issuer: (issuer || 'Certified Credential').slice(0, 150),
      });
    }
    return items.slice(0, 12);
  }
}
