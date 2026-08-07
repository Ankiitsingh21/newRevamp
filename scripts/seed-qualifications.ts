import "dotenv/config";

import fs from "fs";
import path from "path";
import { QualificationLevel } from "../src/generated/prisma/client";
import { prisma } from "../src/config/db";

const readSeed = (fileName: string) => {
  const filePath = path.join(__dirname, "../data", fileName);
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as string[];
};

export const seedQualifications = async () => {
  const byLevel: Partial<Record<QualificationLevel, string[]>> = {
    TEN: ["10th"],
    TWELVE: ["12th"],
    DIPLOMA: readSeed("Diploma.seed.json"),
    GRADUATE: readSeed("UnderGrad.seed.json"),
    POST_GRADUATE: readSeed("PostGrad.seed.json"),
  };

  for (const [level, names] of Object.entries(byLevel) as [
    QualificationLevel,
    string[],
  ][]) {
    for (const name of names) {
      await prisma.qualification.upsert({
        where: { name_level: { name, level } },
        update: { isActive: true },
        create: { name, level },
      });
    }
  }

  const counts = await prisma.qualification.groupBy({
    by: ["level"],
    _count: { _all: true },
  });

  console.log(
    "Qualifications by level:",
    Object.fromEntries(counts.map((c) => [c.level, c._count._all])),
  );
};

if (require.main === module) {
  seedQualifications()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
