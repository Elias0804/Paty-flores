CREATE TABLE "delivery_rates" (
    "id" TEXT NOT NULL,
    "neighborhood" TEXT NOT NULL,
    "normalizedNeighborhood" TEXT NOT NULL,
    "fee" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_rates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_rates_normalizedNeighborhood_key"
ON "delivery_rates"("normalizedNeighborhood");
