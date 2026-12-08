DROP INDEX IF EXISTS "delivery_rates_normalizedNeighborhood_key";

ALTER TABLE "delivery_rates" RENAME COLUMN "neighborhood" TO "location";
ALTER TABLE "delivery_rates" RENAME COLUMN "normalizedNeighborhood" TO "normalizedLocation";

CREATE TYPE "DeliveryRateType" AS ENUM ('NEIGHBORHOOD', 'STREET');

ALTER TABLE "delivery_rates"
ADD COLUMN "matchType" "DeliveryRateType" NOT NULL DEFAULT 'NEIGHBORHOOD';

CREATE UNIQUE INDEX "delivery_rates_matchType_normalizedLocation_key"
ON "delivery_rates"("matchType", "normalizedLocation");

CREATE TABLE "store_settings" (
    "id" TEXT NOT NULL DEFAULT 'store',
    "content" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_settings_pkey" PRIMARY KEY ("id")
);
