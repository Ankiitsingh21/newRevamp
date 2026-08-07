-- CreateEnum
CREATE TYPE "public"."QualificationLevel" AS ENUM ('TEN', 'TWELVE', 'DIPLOMA', 'GRADUATE', 'POST_GRADUATE', 'ANY');

-- CreateEnum
CREATE TYPE "public"."WorkingDays" AS ENUM ('FIVE_DAYS', 'SIX_DAYS');

-- CreateEnum
CREATE TYPE "public"."WorkingStatus" AS ENUM ('SERVING_NOTICE', 'WORKING', 'NOT_WORKING', 'IMMEDIATE_JOINER');

-- CreateEnum
CREATE TYPE "public"."Gender" AS ENUM ('MALE', 'FEMALE', 'ANY');

-- CreateEnum
CREATE TYPE "public"."MaritalStatus" AS ENUM ('SINGLE', 'MARRIED', 'DIVORCED');

-- CreateEnum
CREATE TYPE "public"."WorkerCategory" AS ENUM ('GEN', 'OBC', 'SC_ST');

-- DropForeignKey
ALTER TABLE "public"."Job" DROP CONSTRAINT "Job_jobRoleId_fkey";

-- Backfill jobs that predate required job roles.
INSERT INTO "public"."JobRole" ("name", "functionId", "isActive")
SELECT 'Unspecified', NULL, true
WHERE NOT EXISTS (
  SELECT 1 FROM "public"."JobRole" WHERE "name" = 'Unspecified'
);

UPDATE "public"."Job"
SET "jobRoleId" = (
  SELECT "id" FROM "public"."JobRole" WHERE "name" = 'Unspecified' ORDER BY "id" LIMIT 1
)
WHERE "jobRoleId" IS NULL;

-- AlterTable
ALTER TABLE "public"."Job" DROP COLUMN "benefits",
DROP COLUMN "requirements",
DROP COLUMN "title",
DROP COLUMN "wageMax",
DROP COLUMN "wageMin",
DROP COLUMN "wageType",
ADD COLUMN     "dailyWageMax" INTEGER,
ADD COLUMN     "dailyWageMin" INTEGER,
ADD COLUMN     "freshersOnly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "gender" "public"."Gender" NOT NULL DEFAULT 'ANY',
ADD COLUMN     "maxExperienceMonths" INTEGER,
ADD COLUMN     "monthlyWageMax" INTEGER,
ADD COLUMN     "monthlyWageMin" INTEGER,
ADD COLUMN     "workingDays" "public"."WorkingDays" NOT NULL DEFAULT 'FIVE_DAYS',
ADD COLUMN     "workingStatus" "public"."WorkingStatus",
ADD COLUMN     "yearlyWageMax" INTEGER,
ADD COLUMN     "yearlyWageMin" INTEGER,
ALTER COLUMN "jobRoleId" SET NOT NULL;

ALTER TABLE "public"."Job" ALTER COLUMN "gender" DROP DEFAULT;
ALTER TABLE "public"."Job" ALTER COLUMN "workingDays" DROP DEFAULT;

-- Existing qualifications used free-form string levels. Preserve them as
-- ANY and merge exact duplicate names before the new compound unique key.
WITH duplicate_qualifications AS (
  SELECT "id", MIN("id") OVER (PARTITION BY "name") AS "keepId"
  FROM "public"."Qualification"
)
UPDATE "public"."WorkerEducation" we
SET "qualificationId" = dq."keepId"
FROM duplicate_qualifications dq
WHERE we."qualificationId" = dq."id" AND dq."id" <> dq."keepId";

WITH duplicate_qualifications AS (
  SELECT "id", MIN("id") OVER (PARTITION BY "name") AS "keepId"
  FROM "public"."Qualification"
)
DELETE FROM "public"."JobQualification" jq
USING duplicate_qualifications dq
WHERE jq."qualificationId" = dq."id"
  AND dq."id" <> dq."keepId"
  AND EXISTS (
    SELECT 1
    FROM "public"."JobQualification" existing
    WHERE existing."jobId" = jq."jobId"
      AND existing."qualificationId" = dq."keepId"
  );

WITH duplicate_qualifications AS (
  SELECT "id", MIN("id") OVER (PARTITION BY "name") AS "keepId"
  FROM "public"."Qualification"
)
UPDATE "public"."JobQualification" jq
SET "qualificationId" = dq."keepId"
FROM duplicate_qualifications dq
WHERE jq."qualificationId" = dq."id" AND dq."id" <> dq."keepId";

DELETE FROM "public"."Qualification" q
USING (
  SELECT "id", MIN("id") OVER (PARTITION BY "name") AS "keepId"
  FROM "public"."Qualification"
) dq
WHERE q."id" = dq."id" AND dq."id" <> dq."keepId";

-- AlterTable
ALTER TABLE "public"."Qualification"
ALTER COLUMN "level" TYPE "public"."QualificationLevel"
USING (
  CASE
    WHEN upper("level") IN ('TEN', 'TWELVE', 'DIPLOMA', 'GRADUATE', 'POST_GRADUATE', 'ANY')
      THEN upper("level")
    ELSE 'ANY'
  END
)::"public"."QualificationLevel";

-- AlterTable
ALTER TABLE "public"."WorkerProfile" ADD COLUMN     "category" "public"."WorkerCategory",
ADD COLUMN     "isFresher" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "jobPreference" TEXT,
ADD COLUMN     "maritalStatus" "public"."MaritalStatus",
ADD COLUMN     "noticePeriodDays" INTEGER,
ADD COLUMN     "workingStatus" "public"."WorkingStatus";

-- DropEnum
DROP TYPE "public"."WageType";

-- CreateTable
CREATE TABLE "public"."Benefit" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Benefit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Asset" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."JobBenefit" (
    "jobId" TEXT NOT NULL,
    "benefitId" INTEGER NOT NULL,

    CONSTRAINT "JobBenefit_pkey" PRIMARY KEY ("jobId","benefitId")
);

-- CreateTable
CREATE TABLE "public"."JobAsset" (
    "jobId" TEXT NOT NULL,
    "assetId" INTEGER NOT NULL,

    CONSTRAINT "JobAsset_pkey" PRIMARY KEY ("jobId","assetId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Benefit_name_key" ON "public"."Benefit"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_name_key" ON "public"."Asset"("name");

-- CreateIndex
CREATE INDEX "JobBenefit_benefitId_idx" ON "public"."JobBenefit"("benefitId");

-- CreateIndex
CREATE INDEX "JobAsset_assetId_idx" ON "public"."JobAsset"("assetId");

-- CreateIndex
CREATE UNIQUE INDEX "Qualification_name_level_key" ON "public"."Qualification"("name", "level");

-- AddForeignKey
ALTER TABLE "public"."Job" ADD CONSTRAINT "Job_jobRoleId_fkey" FOREIGN KEY ("jobRoleId") REFERENCES "public"."JobRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobBenefit" ADD CONSTRAINT "JobBenefit_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "public"."Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobBenefit" ADD CONSTRAINT "JobBenefit_benefitId_fkey" FOREIGN KEY ("benefitId") REFERENCES "public"."Benefit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobAsset" ADD CONSTRAINT "JobAsset_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "public"."Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobAsset" ADD CONSTRAINT "JobAsset_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "public"."Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
