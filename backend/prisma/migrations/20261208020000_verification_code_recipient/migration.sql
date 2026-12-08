ALTER TABLE "verification_codes"
ADD COLUMN "recipient" TEXT;

UPDATE "verification_codes" AS code
SET "recipient" = CASE
  WHEN code."channel" = 'EMAIL' THEN user_record."email"
  ELSE COALESCE(user_record."whatsappNumber", '')
END
FROM "users" AS user_record
WHERE user_record."id" = code."userId";

ALTER TABLE "verification_codes"
ALTER COLUMN "recipient" SET NOT NULL;
