-- A history of who changed money records and roles. This only adds an empty
-- table: nothing that exists is touched, and history starts from here.

-- CreateTable
CREATE TABLE "ChangeRecord" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "changes" JSONB,
    "note" TEXT,
    "recordId" TEXT,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,

    CONSTRAINT "ChangeRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChangeRecord_chapterId_createdAt_idx" ON "ChangeRecord"("chapterId", "createdAt");

-- CreateIndex
CREATE INDEX "ChangeRecord_recordId_idx" ON "ChangeRecord"("recordId");

-- AddForeignKey
ALTER TABLE "ChangeRecord" ADD CONSTRAINT "ChangeRecord_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
