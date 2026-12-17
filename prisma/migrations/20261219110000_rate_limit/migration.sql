-- CreateTable
CREATE TABLE "lms_rate_limit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_rate_limit_pkey" PRIMARY KEY ("key")
);
