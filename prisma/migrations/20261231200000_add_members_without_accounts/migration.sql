-- People an officer adds before they sign up. They get a User row that nobody
-- can sign in to. Adding empty columns changes no existing row.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "contactEmail" TEXT,
ADD COLUMN     "rosterChapterId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_rosterChapterId_contactEmail_key" ON "User"("rosterChapterId", "contactEmail");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_rosterChapterId_fkey" FOREIGN KEY ("rosterChapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
