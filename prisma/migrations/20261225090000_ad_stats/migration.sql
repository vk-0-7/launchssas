-- AlterTable
ALTER TABLE "lms_ad_booking" ADD COLUMN     "editedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "lms_ad_stat" (
    "adId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "lms_ad_stat_pkey" PRIMARY KEY ("adId","day")
);

-- AddForeignKey
ALTER TABLE "lms_ad_stat" ADD CONSTRAINT "lms_ad_stat_adId_fkey" FOREIGN KEY ("adId") REFERENCES "lms_ad_booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

