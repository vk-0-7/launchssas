-- AlterTable
ALTER TABLE "lms_product_launch" ADD COLUMN     "relaunchOfId" TEXT,
ADD COLUMN     "supersededAt" TIMESTAMP(3),
ADD COLUMN     "whatsNew" TEXT;

-- CreateIndex
CREATE INDEX "lms_product_launch_relaunchOfId_idx" ON "lms_product_launch"("relaunchOfId");

-- AddForeignKey
ALTER TABLE "lms_product_launch" ADD CONSTRAINT "lms_product_launch_relaunchOfId_fkey" FOREIGN KEY ("relaunchOfId") REFERENCES "lms_product_launch"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- A website has one live launch, now counting only launches that haven't
-- been relaunched: the relaunch takes over and the old page stays up.
DROP INDEX IF EXISTS "lms_product_launch_live_site_key";
-- The original raw-URL index is covered by the site-key one; drop it so a
-- relaunch can go live while the old launch's page stays published.
DROP INDEX IF EXISTS "lms_product_launch_live_site";
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "lms_product_launch" WHERE "published" AND "supersededAt" IS NULL GROUP BY "siteKey" HAVING count(*) > 1) THEN
    RAISE NOTICE 'Some live launches share a site; see the admin Launches tab.';
    EXECUTE format('CREATE UNIQUE INDEX "lms_product_launch_live_site_key" ON "lms_product_launch" ("siteKey") WHERE "published" AND "supersededAt" IS NULL AND "createdAt" > %L', now());
  ELSE
    CREATE UNIQUE INDEX "lms_product_launch_live_site_key" ON "lms_product_launch" ("siteKey") WHERE "published" AND "supersededAt" IS NULL;
  END IF;
END $$;
