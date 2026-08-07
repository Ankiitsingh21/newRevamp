import { MasterDataRepository } from "./master-data.repository";
import { BadRequestError } from "../../common/errors";
import { QualificationLevel } from "../../generated/prisma/client";

const repo = new MasterDataRepository();

type SimpleResourceRepo = typeof repo.industries;

function buildSimpleResourceService(resource: SimpleResourceRepo) {
  return {
    list: () => resource.list(),
    create: async (name: string) => {
      const existing = await resource.findByName(name);
      if (existing) throw new BadRequestError(`${name} already exists`);
      return resource.create(name);
    },
    update: (id: number, data: any) => resource.update(id, data),
    remove: (id: number) => resource.deactivate(id),
  };
}

export const industries = buildSimpleResourceService(repo.industries);
export const functions = buildSimpleResourceService(repo.functions);
export const skills = buildSimpleResourceService(repo.skills);
export const languages = buildSimpleResourceService(repo.languages);
export const benefits = buildSimpleResourceService(repo.benefits);
export const assets = buildSimpleResourceService(repo.assets);

export const findOrCreateIndustry = (name: string) =>
  repo.industries.findOrCreate(name);
export const findOrCreateFunction = (name: string) =>
  repo.functions.findOrCreate(name);
export const findOrCreateBenefit = (name: string) =>
  repo.benefits.findOrCreate(name);
export const findOrCreateAsset = (name: string) =>
  repo.assets.findOrCreate(name);

// ───────────── Locations ─────────────
export const listLocations = () => repo.listLocations();
export const listStates = () => repo.listStates();
export const listCitiesByState = (state: string) =>
  repo.listCitiesByState(state);
export const listCities = () => repo.listCities();
export const listLocalitiesByCity = (city: string, state?: string) =>
  repo.listLocalitiesByCity(city, state);
export const createLocation = (state: string, city: string, locality: string) =>
  repo.createLocation(state, city, locality);
export const updateLocation = (id: number, data: any) =>
  repo.updateLocation(id, data);
export const deleteLocation = (id: number) => repo.deactivateLocation(id);
export const findOrCreateLocation = (
  state: string,
  city: string,
  locality: string,
) => repo.findOrCreateLocation(state, city, locality);

// ───────────── Job roles ─────────────
export const listJobRoles = (functionId?: number) =>
  repo.listJobRoles(functionId);
export const createJobRole = (name: string, functionId?: number) =>
  repo.createJobRole(name, functionId);
export const findOrCreateJobRole = (name: string, functionId?: number) =>
  repo.findOrCreateJobRole(name, functionId);
export const updateJobRole = (id: number, data: any) =>
  repo.updateJobRole(id, data);
export const deleteJobRole = (id: number) => repo.deactivateJobRole(id);

// ───────────── Qualifications ─────────────
export const listQualifications = () => repo.listQualifications();
export const listQualificationsGroupedByLevel = () =>
  repo.listQualificationsGroupedByLevel();
export const findQualificationById = (id: number) =>
  repo.findQualificationById(id);
export const findOrCreateQualification = (
  name: string,
  level: QualificationLevel,
) => repo.findOrCreateQualification(name, level);
export const createQualification = (name: string, level: QualificationLevel) =>
  repo.createQualification(name, level);
export const updateQualification = (id: number, data: any) =>
  repo.updateQualification(id, data);
export const deleteQualification = (id: number) =>
  repo.deactivateQualification(id);
