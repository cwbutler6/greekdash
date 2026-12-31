-- AlterTable
ALTER TABLE "EventOrder" ADD COLUMN     "paymentNote" TEXT,
ADD COLUMN     "stripeCheckoutSessionId" TEXT,
ADD COLUMN     "stripePaymentIntentId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "EventOrder_stripePaymentIntentId_key" ON "EventOrder"("stripePaymentIntentId");
