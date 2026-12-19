import { registerSchema } from './auth';
import { presignAvatarSchema } from './profile';

describe('Phase 1 Validation', () => {
  it('accepts valid public registration payload', () => {
    const parsed = registerSchema.safeParse({
      fullName: 'Jane Doe',
      username: 'jane_doe',
      email: 'JANE@Example.com',
      password: 'StrongPassword123!',
      designation: 'Product Engineer',
      department: 'Engineering',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('jane@example.com');
    }
  });

  it('rejects role escalation attempts on public registration', () => {
    const parsed = registerSchema.safeParse({
      fullName: 'Attacker',
      username: 'attacker',
      email: 'attacker@example.com',
      password: 'StrongPassword123!',
      role: 'SUPER_ADMIN',
    });
    expect(parsed.success).toBe(false);
  });

  it('enforces avatar MIME type and 5MB size limit', () => {
    expect(
      presignAvatarSchema.safeParse({
        filename: 'avatar.png',
        contentType: 'image/png',
        sizeBytes: 1024 * 500,
      }).success,
    ).toBe(true);

    expect(
      presignAvatarSchema.safeParse({
        filename: 'malware.exe',
        contentType: 'application/octet-stream',
        sizeBytes: 1024,
      }).success,
    ).toBe(false);

    expect(
      presignAvatarSchema.safeParse({
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
        sizeBytes: 6 * 1024 * 1024,
      }).success,
    ).toBe(false);
  });
});
