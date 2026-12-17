-- CreateTable
CREATE TABLE "lms_blog_post" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "coverImage" TEXT,
    "productId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_blog_post_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lms_blog_post_slug_key" ON "lms_blog_post"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "lms_blog_post_productId_key" ON "lms_blog_post"("productId");

-- CreateIndex
CREATE INDEX "lms_blog_post_publishedAt_idx" ON "lms_blog_post"("publishedAt");

-- AddForeignKey
ALTER TABLE "lms_blog_post" ADD CONSTRAINT "lms_blog_post_productId_fkey" FOREIGN KEY ("productId") REFERENCES "lms_product_launch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

