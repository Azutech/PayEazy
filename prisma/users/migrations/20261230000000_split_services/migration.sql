-- AlterTable
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "VerificationCode" (
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationCode_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutboxEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "OutboxEvent_processedAt_availableAt_idx" ON "OutboxEvent"("processedAt", "availableAt");

-- AddForeignKey
ALTER TABLE "VerificationCode" ADD CONSTRAINT "VerificationCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- "Tokens" only ever held plain-text codes that expired after 15 minutes.
DROP TABLE "Tokens";

-- Anyone who was ever activated has verified; a later deactivation must stick.
UPDATE "User" SET "emailVerifiedAt" = "createdAt" WHERE "isActive" OR "status" IS NOT NULL;

-- Emails are matched in lower case from now on. If two accounts differ only by
-- case, the oldest keeps the address and the others are left as they are.
WITH ranked AS (
    SELECT "id", lower(trim("email")) AS norm,
           row_number() OVER (PARTITION BY lower(trim("email")) ORDER BY "createdAt", "id") AS n
    FROM "User"
)
UPDATE "User" u SET "email" = r.norm FROM ranked r
WHERE r."id" = u."id" AND r.n = 1 AND u."email" <> r.norm
  AND NOT EXISTS (SELECT 1 FROM "User" o WHERE o."email" = r.norm);

-- Same for phone numbers, which were stored as typed.
WITH cleaned AS (
    SELECT "id", "createdAt", regexp_replace("phoneNumber", '[\s().-]', '', 'g') AS c FROM "User"
), normalized AS (
    SELECT "id", "createdAt", CASE
        WHEN c LIKE '0%' THEN '+234' || substr(c, 2)
        WHEN c LIKE '234%' THEN '+' || c
        WHEN c LIKE '+%' THEN c
        ELSE '+234' || c END AS norm
    FROM cleaned
), ranked AS (
    SELECT "id", norm, row_number() OVER (PARTITION BY norm ORDER BY "createdAt", "id") AS n FROM normalized
)
UPDATE "User" u SET "phoneNumber" = r.norm FROM ranked r
WHERE r."id" = u."id" AND r.n = 1 AND r.norm ~ '^\+[1-9][0-9]{9,14}$' AND u."phoneNumber" <> r.norm
  AND NOT EXISTS (SELECT 1 FROM "User" o WHERE o."phoneNumber" = r.norm);

-- Existing users get a wallet in the wallet service through the normal path.
INSERT INTO "OutboxEvent" ("id", "type", "payload")
SELECT gen_random_uuid()::text, 'user.registered',
       jsonb_build_object('userId', "id", 'holderName', trim(concat_ws(' ', "firstName", "lastName")))
FROM "User";
