CREATE TABLE "categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

INSERT INTO "categories" ("id", "name", "updatedAt")
SELECT 'cat_' || md5(category), category, CURRENT_TIMESTAMP
FROM (
    SELECT DISTINCT category
    FROM "products"
    WHERE NULLIF(BTRIM(category), '') IS NOT NULL
) categories
ON CONFLICT ("name") DO NOTHING;
