-- Phase 4 PostgreSQL Performance Indexes (non-destructive, additive)

CREATE INDEX IF NOT EXISTS "RefreshToken_userId_revokedAt_idx"
  ON "RefreshToken"("userId", "revokedAt");

CREATE INDEX IF NOT EXISTS "RefreshToken_expiresAt_idx"
  ON "RefreshToken"("expiresAt");

CREATE INDEX IF NOT EXISTS "Resume_userId_updatedAt_idx"
  ON "Resume"("userId", "updatedAt");

CREATE INDEX IF NOT EXISTS "AuditLog_targetId_createdAt_idx"
  ON "AuditLog"("targetId", "createdAt");
