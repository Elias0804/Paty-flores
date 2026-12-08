ALTER TABLE "categories"
ADD COLUMN "imageUrl" TEXT;

ALTER TABLE "products"
ADD COLUMN "brand" TEXT,
ADD COLUMN "whatsappProductId" TEXT,
ADD COLUMN "whatsappRetailerId" TEXT,
ADD COLUMN "whatsappProductUrl" TEXT,
ADD COLUMN "whatsappAvailability" TEXT,
ADD COLUMN "whatsappCurrency" TEXT,
ADD COLUMN "whatsappCatalogData" JSONB;

CREATE UNIQUE INDEX "products_whatsappProductId_key"
ON "products"("whatsappProductId");
