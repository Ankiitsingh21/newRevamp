-- Simplify ApplicationStatus down to applied / accepted / rejected.
-- Existing rows in the old in-between states (shortlisted,
-- interview_scheduled, hired) are collapsed into "accepted" so no
-- application silently disappears from reports.
ALTER TYPE "ApplicationStatus" RENAME TO "ApplicationStatus_old";

CREATE TYPE "ApplicationStatus" AS ENUM ('applied', 'accepted', 'rejected');

ALTER TABLE "Application" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "Application"
  ALTER COLUMN "status" TYPE "ApplicationStatus"
  USING (
    CASE "status"::text
      WHEN 'shortlisted' THEN 'accepted'
      WHEN 'interview_scheduled' THEN 'accepted'
      WHEN 'hired' THEN 'accepted'
      ELSE "status"::text
    END
  )::"ApplicationStatus";

ALTER TABLE "Application" ALTER COLUMN "status" SET DEFAULT 'applied';

DROP TYPE "ApplicationStatus_old";

-- Faster "cities in a state" / "localities in a city" lookups.
CREATE INDEX IF NOT EXISTS "Location_state_idx" ON "Location"("state");
CREATE INDEX IF NOT EXISTS "Location_state_city_idx" ON "Location"("state", "city");
