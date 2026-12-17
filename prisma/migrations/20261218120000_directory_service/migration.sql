-- CreateTable
CREATE TABLE "lms_submission_site" (
    "domain" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "access" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "reason" TEXT,
    "modeOverride" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "successes" INTEGER NOT NULL DEFAULT 0,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_submission_site_pkey" PRIMARY KEY ("domain")
);

-- CreateTable
CREATE TABLE "lms_directory_order" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "website" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "logo" TEXT NOT NULL,
    "screenshot" TEXT,
    "details" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_payment',
    "issue" TEXT,
    "priceCents" INTEGER NOT NULL,
    "checkoutId" TEXT,
    "paymentId" TEXT,
    "paidAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_directory_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lms_directory_task" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "siteDomain" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "reason" TEXT,
    "note" TEXT,
    "listingUrl" TEXT,
    "proof" TEXT,
    "log" JSONB,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "runAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "liveAt" TIMESTAMP(3),
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_directory_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lms_listing_inbox" (
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "listingEmail" TEXT,
    "status" TEXT NOT NULL DEFAULT 'none',
    "verifyCode" TEXT,
    "verifySentAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_listing_inbox_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "lms_inbound_email" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "fromAddress" TEXT NOT NULL,
    "fromDomain" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "links" JSONB NOT NULL,
    "codes" JSONB NOT NULL,
    "authOk" BOOLEAN NOT NULL DEFAULT false,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "lms_inbound_email_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lms_directory_account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "siteDomain" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_directory_account_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lms_directory_order_checkoutId_key" ON "lms_directory_order"("checkoutId");

-- CreateIndex
CREATE INDEX "lms_directory_order_userId_createdAt_idx" ON "lms_directory_order"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "lms_directory_order_website_idx" ON "lms_directory_order"("website");

-- CreateIndex
CREATE INDEX "lms_directory_task_status_runAfter_idx" ON "lms_directory_task"("status", "runAfter");

-- CreateIndex
CREATE INDEX "lms_directory_task_siteDomain_status_idx" ON "lms_directory_task"("siteDomain", "status");

-- CreateIndex
CREATE UNIQUE INDEX "lms_directory_task_orderId_siteDomain_key" ON "lms_directory_task"("orderId", "siteDomain");

-- CreateIndex
CREATE UNIQUE INDEX "lms_listing_inbox_token_key" ON "lms_listing_inbox"("token");

-- CreateIndex
CREATE INDEX "lms_inbound_email_userId_receivedAt_idx" ON "lms_inbound_email"("userId", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "lms_inbound_email_userId_messageId_key" ON "lms_inbound_email"("userId", "messageId");

-- CreateIndex
CREATE UNIQUE INDEX "lms_directory_account_userId_siteDomain_email_key" ON "lms_directory_account"("userId", "siteDomain", "email");

-- AddForeignKey
ALTER TABLE "lms_directory_order" ADD CONSTRAINT "lms_directory_order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_directory_task" ADD CONSTRAINT "lms_directory_task_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "lms_directory_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_listing_inbox" ADD CONSTRAINT "lms_listing_inbox_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_inbound_email" ADD CONSTRAINT "lms_inbound_email_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_directory_account" ADD CONSTRAINT "lms_directory_account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A website can have only one paid directory order at a time, so two people
-- can't both pay to submit the same product.
CREATE UNIQUE INDEX "lms_directory_order_paid_website_key" ON "lms_directory_order"("website") WHERE "status" = 'paid';
