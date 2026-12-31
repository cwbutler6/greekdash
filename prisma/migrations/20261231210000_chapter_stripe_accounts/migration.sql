-- Each chapter's own Stripe account, and the payment page last opened for a due
ALTER TABLE "Chapter" ADD COLUMN "stripeConnectReady" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Chapter_stripeConnectAccountId_key" ON "Chapter"("stripeConnectAccountId");
ALTER TABLE "DuesPayment" ADD COLUMN "stripeCheckoutSessionId" TEXT;
