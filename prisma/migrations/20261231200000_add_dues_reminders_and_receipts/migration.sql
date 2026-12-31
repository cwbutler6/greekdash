-- Automatic dues reminders and receipts. Both start off for every chapter.

-- CreateEnum
CREATE TYPE "DuesReminderStage" AS ENUM ('WEEK_BEFORE', 'DUE_DAY', 'WEEK_LATE', 'MONTH_LATE');

-- AlterTable
ALTER TABLE "Chapter" ADD COLUMN     "duesReceiptsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "duesRemindersEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "DuesPayment" ADD COLUMN     "receiptSentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "DuesReminder" (
    "id" TEXT NOT NULL,
    "stage" "DuesReminderStage" NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "duesPaymentId" TEXT NOT NULL,

    CONSTRAINT "DuesReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DuesReminder_duesPaymentId_stage_dueDate_key" ON "DuesReminder"("duesPaymentId", "stage", "dueDate");

-- AddForeignKey
ALTER TABLE "DuesReminder" ADD CONSTRAINT "DuesReminder_duesPaymentId_fkey" FOREIGN KEY ("duesPaymentId") REFERENCES "DuesPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
