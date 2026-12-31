-- CreateTable
CREATE TABLE "PasswordTries" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordTries_pkey" PRIMARY KEY ("key")
);

