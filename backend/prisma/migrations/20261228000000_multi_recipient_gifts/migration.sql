ALTER TABLE "orders"
ADD COLUMN "recipientName" TEXT,
ADD COLUMN "giftFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "orderGroupId" TEXT;

CREATE INDEX "orders_orderGroupId_idx" ON "orders"("orderGroupId");
