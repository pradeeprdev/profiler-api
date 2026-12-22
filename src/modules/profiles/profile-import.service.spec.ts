import { BadRequestException } from '@nestjs/common';
import { ProfileImportService } from './profile-import.service';

describe('ProfileImportService', () => {
  const service = new ProfileImportService();

  it('extracts structured profile fields from Deedy LaTeX / resume text', async () => {
    const tex = `
\\namesection{Pradeep}{Rawat}{
\\href{mailto:pradeeprawat1717@gmail.com}{pradeeprawat1717@gmail.com} |
+91-8982748401 |
\\href{https://www.pradeepdev.com}{\\textcolor{blue}{Portfolio}} |
\\href{https://github.com/pradeeprdev}{\\textcolor{blue}{GitHub}} |
\\href{https://www.linkedin.com/in/pradeeprawatdev/}{\\textcolor{blue}{LinkedIn}}
}
\\section{Technical Skills}
\\textbf{Front-End}\\\\
React.js \\textbullet{} Next.js \\textbullet{} TypeScript
\\section{Education}
\\subsection{Amity University}
\\descript{B.Tech Computer Science}
\\descript{Aug 2020 -- Jul 2024}
\\location{CGPA: 8.13/10}
\\section{Experience}
\\runsubsection{JPLoft}
\\descript{| MERN Stack Developer}
\\location{May 2025 -- Mar 2026}
\\begin{tightemize}
\\item Built mentor profiles for 500+ mentors.
\\end{tightemize}
\\section{Selected Projects}
\\runsubsection{Heymen's}
\\descript{| Freelance Full Stack Developer}
\\location{Apr 2026 -- Present | \\href{https://heymens.in}{\\textcolor{blue}{Website}}}
\\begin{tightemize}
\\item Built ecommerce platform using Next.js and Supabase.
\\end{tightemize}
`;

    const draft = await service.extractFromInput({
      sourceType: 'text',
      text: tex,
    });

    expect(draft.fullName).toBe('Pradeep Rawat');
    expect(draft.email).toBe('pradeeprawat1717@gmail.com');
    expect(draft.phone).toContain('8982748401');
    expect(draft.socialLinks.github).toBe('https://github.com/pradeeprdev');
    expect(draft.socialLinks.linkedin).toBe(
      'https://www.linkedin.com/in/pradeeprawatdev/',
    );
    expect(draft.skills).toEqual(
      expect.arrayContaining(['React.js', 'Next.js', 'TypeScript']),
    );
    expect(draft.experiences.length).toBeGreaterThanOrEqual(1);
    expect(draft.experiences[0].organization).toBe('JPLoft');
    expect(draft.experiences[0].title).toBe('MERN Stack Developer');
    expect(draft.educations[0].institution).toBe('Amity University');
    expect(draft.educations[0].startYear).toBe(2020);
    expect(draft.projects[0].title).toBe("Heymen's");
    expect(draft.projects[0].liveUrl).toBe('https://heymens.in');
  });

  it('blocks private/loopback SSRF URLs before fetching', async () => {
    await expect(
      service.assertSafePublicUrl('http://127.0.0.1:4000/api/v1/health'),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.assertSafePublicUrl('http://169.254.169.254/latest/meta-data'),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.assertSafePublicUrl('http://localhost:3000'),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.assertSafePublicUrl('ftp://example.com/resume.pdf'),
    ).rejects.toThrow(BadRequestException);
  });

  it('extracts JSON-LD, links, and content from portfolio HTML', () => {
    const html = `
      <html>
        <head>
          <title>Aarav Mehta | Full Stack Engineer</title>
          <meta name="description" content="Building resilient web apps with Next.js and PostgreSQL." />
          <script type="application/ld+json">
            {"@type":"Person","name":"Aarav Mehta","jobTitle":"Staff Engineer","knowsAbout":["TypeScript","NestJS"]}
          </script>
        </head>
        <body>
          <h1>Aarav Mehta</h1>
          <a href="mailto:aarav@example.com">Email</a>
          <a href="https://github.com/aaravmehta">GitHub</a>
        </body>
      </html>
    `;
    const parsed = service.parseHtmlDocument(html, 'https://aaravmehta.dev');
    const draft = service.parseStructuredText(
      parsed.text,
      'url',
      'Website: https://aaravmehta.dev',
      parsed.metadata,
    );

    expect(draft.fullName).toBe('Aarav Mehta');
    expect(draft.headline).toBe('Staff Engineer');
    expect(draft.email).toBe('aarav@example.com');
    expect(draft.socialLinks.github).toBe('https://github.com/aaravmehta');
    expect(draft.skills).toEqual(
      expect.arrayContaining(['TypeScript', 'NestJS']),
    );
  });
});
