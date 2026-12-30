-- The activity log and transactions are always read one chapter at a time,
-- newest first. Without these, finding a quiet chapter's latest entries reads
-- through every other chapter's.

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AuditLog_chapterId_createdAt_idx" ON "AuditLog"("chapterId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Transaction_chapterId_createdAt_idx" ON "Transaction"("chapterId", "createdAt");

-- DropIndex (the new indexes also cover lookups by chapter alone)
DROP INDEX IF EXISTS "AuditLog_chapterId_idx";

-- DropIndex
DROP INDEX IF EXISTS "Transaction_chapterId_idx";
