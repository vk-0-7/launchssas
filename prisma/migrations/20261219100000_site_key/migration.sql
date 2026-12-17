-- One product per site: compare websites by a normalized key instead of the
-- raw URL, so www., http/https, ?query, #fragment and trailing-slash variants
-- of the same site count as the same product. Keep in sync with
-- src/lib/site-key.ts.
ALTER TABLE "lms_product_launch" ADD COLUMN "siteKey" TEXT GENERATED ALWAYS AS (
  regexp_replace(lower(regexp_replace(regexp_replace(regexp_replace("website", '^https?://', '', 'i'), '[?#].*$', ''), '/+$', '')), '^www\.', '')
) STORED NOT NULL;
ALTER TABLE "lms_directory_order" ADD COLUMN "siteKey" TEXT GENERATED ALWAYS AS (
  regexp_replace(lower(regexp_replace(regexp_replace(regexp_replace("website", '^https?://', '', 'i'), '[?#].*$', ''), '/+$', '')), '^www\.', '')
) STORED NOT NULL;

CREATE INDEX "lms_product_launch_siteKey_createdAt_idx" ON "lms_product_launch"("siteKey", "createdAt");
DROP INDEX IF EXISTS "lms_directory_order_website_idx";
CREATE INDEX "lms_directory_order_siteKey_idx" ON "lms_directory_order"("siteKey");

-- If existing rows already hold the same site twice, the new unique indexes
-- only cover rows created from now on; the app checks the key under a lock
-- for every new launch and order either way.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "lms_product_launch" WHERE "published" GROUP BY "siteKey" HAVING count(*) > 1) THEN
    RAISE NOTICE 'Some live launches share a site; see the admin Launches tab.';
    EXECUTE format('CREATE UNIQUE INDEX "lms_product_launch_live_site_key" ON "lms_product_launch" ("siteKey") WHERE "published" AND "createdAt" > %L', now());
  ELSE
    CREATE UNIQUE INDEX "lms_product_launch_live_site_key" ON "lms_product_launch" ("siteKey") WHERE "published";
  END IF;
  IF EXISTS (SELECT 1 FROM "lms_directory_order" WHERE "status" = 'paid' GROUP BY "siteKey" HAVING count(*) > 1) THEN
    RAISE NOTICE 'Some paid directory orders share a site.';
    EXECUTE format('CREATE UNIQUE INDEX "lms_directory_order_paid_site_key" ON "lms_directory_order" ("siteKey") WHERE "status" = ''paid'' AND "createdAt" > %L', now());
  ELSE
    CREATE UNIQUE INDEX "lms_directory_order_paid_site_key" ON "lms_directory_order" ("siteKey") WHERE "status" = 'paid';
  END IF;
END $$;
