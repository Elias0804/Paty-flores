CREATE TYPE "FulfillmentMethod" AS ENUM ('DELIVERY', 'PICKUP');
CREATE TYPE "VerificationPurpose" AS ENUM ('PASSWORD_RESET', 'WHATSAPP_VERIFY');
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'WHATSAPP');
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

ALTER TABLE "users"
ADD COLUMN "whatsappNumber" TEXT,
ADD COLUMN "whatsappVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "priceAlertsOptIn" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "users_whatsappNumber_key" ON "users"("whatsappNumber");

ALTER TABLE "orders"
ADD COLUMN "fulfillmentMethod" "FulfillmentMethod" NOT NULL DEFAULT 'DELIVERY';

CREATE TABLE "delivery_exclusions" (
    "id" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "normalizedLocation" TEXT NOT NULL,
    "matchType" "DeliveryRateType" NOT NULL DEFAULT 'NEIGHBORHOOD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "delivery_exclusions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_exclusions_matchType_normalizedLocation_key"
ON "delivery_exclusions"("matchType", "normalizedLocation");

CREATE TABLE "verification_codes" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" "VerificationPurpose" NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "verification_codes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "verification_codes_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "verification_codes_userId_purpose_channel_createdAt_idx"
ON "verification_codes"("userId", "purpose", "channel", "createdAt");

CREATE TABLE "notification_outbox" (
    "id" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'EMAIL',
    "recipient" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notification_outbox_status_availableAt_createdAt_idx"
ON "notification_outbox"("status", "availableAt", "createdAt");
