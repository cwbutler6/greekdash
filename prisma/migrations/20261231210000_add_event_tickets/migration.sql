-- CreateEnum
CREATE TYPE "TicketAudience" AS ENUM ('EVERYONE', 'MEMBERS');

-- CreateEnum
CREATE TYPE "TicketPaymentStatus" AS ENUM ('FREE', 'UNPAID', 'PAID', 'REFUNDED');

-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'EVENT_TICKET';

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "paymentInstructions" TEXT;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "eventOrderId" TEXT;

-- CreateTable
CREATE TABLE "EventTicketType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceCents" INTEGER NOT NULL DEFAULT 0,
    "quantity" INTEGER,
    "maxPerPerson" INTEGER NOT NULL DEFAULT 10,
    "audience" "TicketAudience" NOT NULL DEFAULT 'EVERYONE',
    "isOnSale" BOOLEAN NOT NULL DEFAULT true,
    "salesEndAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "eventId" TEXT NOT NULL,

    CONSTRAINT "EventTicketType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventOrder" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "buyerName" TEXT NOT NULL,
    "buyerEmail" TEXT,
    "totalCents" INTEGER NOT NULL,
    "paymentStatus" "TicketPaymentStatus" NOT NULL,
    "paymentMethod" TEXT,
    "paidAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "eventId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "userId" TEXT,

    CONSTRAINT "EventOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventTicket" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "attendeeName" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "canceledAt" TIMESTAMP(3),
    "checkedInAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eventId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "ticketTypeId" TEXT NOT NULL,

    CONSTRAINT "EventTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventTicketType_eventId_idx" ON "EventTicketType"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "EventOrder_token_key" ON "EventOrder"("token");

-- CreateIndex
CREATE INDEX "EventOrder_eventId_idx" ON "EventOrder"("eventId");

-- CreateIndex
CREATE INDEX "EventOrder_chapterId_paidAt_idx" ON "EventOrder"("chapterId", "paidAt");

-- CreateIndex
CREATE INDEX "EventOrder_userId_idx" ON "EventOrder"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EventTicket_code_key" ON "EventTicket"("code");

-- CreateIndex
CREATE INDEX "EventTicket_eventId_canceledAt_idx" ON "EventTicket"("eventId", "canceledAt");

-- CreateIndex
CREATE INDEX "EventTicket_orderId_idx" ON "EventTicket"("orderId");

-- CreateIndex
CREATE INDEX "EventTicket_ticketTypeId_idx" ON "EventTicket"("ticketTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_eventOrderId_key" ON "Transaction"("eventOrderId");

-- AddForeignKey
ALTER TABLE "EventTicketType" ADD CONSTRAINT "EventTicketType_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventOrder" ADD CONSTRAINT "EventOrder_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventOrder" ADD CONSTRAINT "EventOrder_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventOrder" ADD CONSTRAINT "EventOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTicket" ADD CONSTRAINT "EventTicket_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTicket" ADD CONSTRAINT "EventTicket_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "EventOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTicket" ADD CONSTRAINT "EventTicket_ticketTypeId_fkey" FOREIGN KEY ("ticketTypeId") REFERENCES "EventTicketType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_eventOrderId_fkey" FOREIGN KEY ("eventOrderId") REFERENCES "EventOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

