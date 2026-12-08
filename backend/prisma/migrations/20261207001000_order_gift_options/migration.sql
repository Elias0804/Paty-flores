ALTER TABLE "orders"
ADD COLUMN "recipientMessage" TEXT,
ADD COLUMN "anonymousGift" BOOLEAN NOT NULL DEFAULT false;
