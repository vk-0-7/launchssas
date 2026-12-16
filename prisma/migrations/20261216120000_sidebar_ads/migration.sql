CREATE TABLE "lms_ad_booking" (
 "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "website" TEXT NOT NULL,
 "name" TEXT NOT NULL, "tagline" TEXT NOT NULL, "description" TEXT NOT NULL,
 "logo" TEXT, "slot" TEXT NOT NULL, "priceCents" INTEGER NOT NULL DEFAULT 499,
 "planIdentifier" TEXT NOT NULL, "renewalConsentAt" TIMESTAMP(3) NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'pending', "checkoutId" TEXT UNIQUE,
 "subscriptionId" TEXT UNIQUE, "paidUntil" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "lms_ad_booking_userId_createdAt_idx" ON "lms_ad_booking"("userId","createdAt");
CREATE INDEX "lms_ad_booking_status_paidUntil_idx" ON "lms_ad_booking"("status","paidUntil");
