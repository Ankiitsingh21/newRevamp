import { prisma } from "../../config/db";
import { QualificationLevel } from "../../generated/prisma/client";

type SimpleModel =
  | "industry"
  | "jobFunction"
  | "skill"
  | "language"
  | "benefit"
  | "asset";

function buildSimpleResourceRepo(modelName: SimpleModel) {
  const model = (prisma as any)[modelName];
  return {
    list: () => model.findMany({ where: { isActive: true } }),
    findByName: (name: string) => model.findUnique({ where: { name } }),
    findOrCreate: (name: string) =>
      model.upsert({
        where: { name },
        update: { isActive: true },
        create: { name },
      }),
    create: (name: string) => model.create({ data: { name } }),
    update: (id: number, data: Partial<{ name: string; isActive: boolean }>) =>
      model.update({ where: { id }, data }),
    deactivate: (id: number) =>
      model.update({ where: { id }, data: { isActive: false } }),
  };
}

export class MasterDataRepository {
  industries = buildSimpleResourceRepo("industry");
  functions = buildSimpleResourceRepo("jobFunction");
  skills = buildSimpleResourceRepo("skill");
  languages = buildSimpleResourceRepo("language");
  benefits = buildSimpleResourceRepo("benefit");
  assets = buildSimpleResourceRepo("asset");

  // ───────────── Locations ─────────────
  // Hierarchy is state -> city -> locality. The Location table stays a
  // single flat table (state, city, locality per row) instead of three
  // separate tables — every row already carries the full state/city/
  // locality chain, so "all cities in a state" and "all localities in a
  // city" are just filtered/distinct queries on it. That avoids a bigger
  // migration touching Job.locationId / WorkerPreferredLocation for a
  // hierarchy that this flat shape already expresses. state/state+city
  // indexes were added so those filtered queries stay fast as the table
  // grows past a few thousand rows.
  listLocations() {
    return prisma.location.findMany({ where: { isActive: true } });
  }

  listStates() {
    return prisma.location
      .findMany({
        where: { isActive: true },
        select: { state: true },
        distinct: ["state"],
        orderBy: { state: "asc" },
      })
      .then((rows) => rows.map((r) => r.state));
  }

  listCitiesByState(state: string) {
    return prisma.location
      .findMany({
        where: { state, isActive: true },
        select: { city: true },
        distinct: ["city"],
        orderBy: { city: "asc" },
      })
      .then((rows) => rows.map((r) => r.city));
  }

  listCities() {
    return prisma.location
      .findMany({
        where: { isActive: true },
        select: { city: true },
        distinct: ["city"],
      })
      .then((rows) => rows.map((r) => r.city));
  }

  // `state` is optional — pass it whenever you have it (e.g. the client
  // already knows which state the user picked) to disambiguate cities
  // that share a name across states.
  listLocalitiesByCity(city: string, state?: string) {
    return prisma.location.findMany({
      where: { city, isActive: true, ...(state ? { state } : {}) },
    });
  }

  createLocation(state: string, city: string, locality: string) {
    return prisma.location.create({ data: { state, city, locality } });
  }

  findOrCreateLocation(state: string, city: string, locality: string) {
    return prisma.location.upsert({
      where: { state_city_locality: { state, city, locality } },
      update: { isActive: true },
      create: { state, city, locality },
    });
  }

  updateLocation(
    id: number,
    data: Partial<{
      state: string;
      city: string;
      locality: string;
      isActive: boolean;
    }>,
  ) {
    return prisma.location.update({ where: { id }, data });
  }

  deactivateLocation(id: number) {
    return prisma.location.update({ where: { id }, data: { isActive: false } });
  }

  // ───────────── Job roles (has functionId) ─────────────
  listJobRoles(functionId?: number) {
    return prisma.jobRole.findMany({
      where: { isActive: true, ...(functionId ? { functionId } : {}) },
    });
  }

  createJobRole(name: string, functionId?: number) {
    return prisma.jobRole.create({ data: { name, functionId } });
  }

  async findOrCreateJobRole(name: string, functionId?: number) {
    const existing = await prisma.jobRole.findFirst({ where: { name } });
    if (existing) return existing;
    return prisma.jobRole.create({ data: { name, functionId } });
  }

  updateJobRole(
    id: number,
    data: Partial<{ name: string; functionId: number; isActive: boolean }>,
  ) {
    return prisma.jobRole.update({ where: { id }, data });
  }

  deactivateJobRole(id: number) {
    return prisma.jobRole.update({ where: { id }, data: { isActive: false } });
  }

  // ───────────── Qualifications (has level) ─────────────
  listQualifications() {
    return prisma.qualification.findMany({ where: { isActive: true } });
  }

  createQualification(name: string, level: QualificationLevel) {
    return prisma.qualification.create({ data: { name, level } });
  }

  findQualificationById(id: number) {
    return prisma.qualification.findUnique({ where: { id } });
  }

  findOrCreateQualification(name: string, level: QualificationLevel) {
    return prisma.qualification.upsert({
      where: { name_level: { name, level } },
      update: { isActive: true },
      create: { name, level },
    });
  }

  async listQualificationsGroupedByLevel() {
    const rows = await prisma.qualification.findMany({
      where: { isActive: true },
      orderBy: [{ level: "asc" }, { name: "asc" }],
    });
    const grouped: Record<QualificationLevel, typeof rows> = {
      TEN: [],
      TWELVE: [],
      DIPLOMA: [],
      GRADUATE: [],
      POST_GRADUATE: [],
      ANY: [],
    };
    for (const row of rows) grouped[row.level].push(row);
    return grouped;
  }

  updateQualification(
    id: number,
    data: Partial<{
      name: string;
      level: QualificationLevel;
      isActive: boolean;
    }>,
  ) {
    return prisma.qualification.update({ where: { id }, data });
  }

  deactivateQualification(id: number) {
    return prisma.qualification.update({
      where: { id },
      data: { isActive: false },
    });
  }
}
