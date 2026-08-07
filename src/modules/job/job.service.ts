import { JobRepository } from "./job.repository";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../../common/errors";
import * as masterDataSvc from "../master-data/master-data.service";

const repo = new JobRepository();

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  draft: ["active", "closed"],
  active: ["closed"],
  closed: [],
};

export const createJob = async (
  postedBy: string,
  body: Record<string, any>,
) => {
  const data = await resolveJobPayload(body, true);
  return repo.create(postedBy, data as any);
};

const resolveJobPayload = async (
  body: Record<string, any>,
  requireCreateFields = false,
) => {
  const {
    description,
    responsibilities,
    industryId,
    industryName,
    functionId,
    functionName,
    jobRoleId,
    jobRoleName,
    locationId,
    dailyWageMin,
    dailyWageMax,
    monthlyWageMin,
    monthlyWageMax,
    yearlyWageMin,
    yearlyWageMax,
    shiftType,
    jobType,
    headcountRequired,
    minExperienceMonths,
    maxExperienceMonths,
    freshersOnly,
    gender,
    workingDays,
    workingStatus,
    skillIds,
    qualificationIds,
    benefitNames,
    assetNames,
  } = body;

  const resolvedIndustryId =
    industryId ??
    (industryName
      ? (await masterDataSvc.findOrCreateIndustry(industryName)).id
      : undefined);
  if (requireCreateFields && !resolvedIndustryId) {
    throw new BadRequestError("industryId or industryName is required");
  }

  const resolvedFunctionId =
    functionId ??
    (functionName
      ? (await masterDataSvc.findOrCreateFunction(functionName)).id
      : undefined);

  const resolvedJobRoleId =
    jobRoleId ??
    (jobRoleName
      ? (
          await masterDataSvc.findOrCreateJobRole(
            jobRoleName,
            resolvedFunctionId,
          )
        ).id
      : undefined);
  if (requireCreateFields && !resolvedJobRoleId) {
    throw new BadRequestError("jobRoleId or jobRoleName is required");
  }

  const benefitIds = Array.isArray(benefitNames)
    ? await Promise.all(
        benefitNames.map((n: string) =>
          masterDataSvc.findOrCreateBenefit(n).then((b) => b.id),
        ),
      )
    : undefined;
  const assetIds = Array.isArray(assetNames)
    ? await Promise.all(
        assetNames.map((n: string) =>
          masterDataSvc.findOrCreateAsset(n).then((a) => a.id),
        ),
      )
    : undefined;

  const data: Record<string, any> = {};
  const assign = (key: string, value: any) => {
    if (value !== undefined) data[key] = value;
  };

  assign("description", description);
  assign(
    "responsibilities",
    responsibilities === undefined
      ? requireCreateFields
        ? []
        : undefined
      : Array.isArray(responsibilities)
        ? responsibilities
        : [],
  );
  assign("industryId", resolvedIndustryId);
  assign("functionId", resolvedFunctionId);
  assign("jobRoleId", resolvedJobRoleId);
  assign("locationId", locationId);
  assign("dailyWageMin", dailyWageMin);
  assign("dailyWageMax", dailyWageMax);
  assign("monthlyWageMin", monthlyWageMin);
  assign("monthlyWageMax", monthlyWageMax);
  assign("yearlyWageMin", yearlyWageMin);
  assign("yearlyWageMax", yearlyWageMax);
  assign("shiftType", shiftType);
  assign("jobType", jobType);
  assign("headcountRequired", headcountRequired);
  assign("minExperienceMonths", freshersOnly ? undefined : minExperienceMonths);
  assign("maxExperienceMonths", freshersOnly ? undefined : maxExperienceMonths);
  assign(
    "freshersOnly",
    freshersOnly === undefined ? undefined : !!freshersOnly,
  );
  assign("gender", gender);
  assign("workingDays", workingDays);
  assign("workingStatus", workingStatus);
  assign("skillIds", skillIds);
  assign("qualificationIds", qualificationIds);
  assign("benefitIds", benefitIds);
  assign("assetIds", assetIds);

  if (requireCreateFields && data.minExperienceMonths === undefined) {
    data.minExperienceMonths = data.freshersOnly ? undefined : 0;
  }
  if (requireCreateFields && data.freshersOnly === undefined) {
    data.freshersOnly = false;
  }

  return data;
};

// Role-aware listing:
// worker -> active jobs only
// recruiter -> only their own posted jobs
// super_admin -> everything
export const listJobs = async (role?: string, userId?: string) => {
  if (!role || !userId) return repo.listActive();
  if (role === "worker") return repo.listActive();
  if (role === "recruiter") return repo.listByPoster(userId);
  return repo.listAll();
};

export const getJob = async (id: string) => {
  const job = await repo.findById(id);
  if (!job) throw new NotFoundError("Job not found");
  return job;
};

export const getJobForUser = async (
  id: string,
  currentUser?: { id: string; role: string },
) => {
  const job = await getJob(id);
  if (job.status === "active") return job;
  if (currentUser?.role === "super_admin") return job;
  if (currentUser?.role === "recruiter" && job.postedBy === currentUser.id) {
    return job;
  }

  throw new NotFoundError("Job not found");
};

const assertOwnerOrAdmin = (
  job: { postedBy: string },
  currentUser: { id: string; role: string },
) => {
  if (currentUser.role === "super_admin") return;
  if (job.postedBy !== currentUser.id) {
    throw new ForbiddenError("You can only modify jobs you posted");
  }
};

export const updateJob = async (
  id: string,
  currentUser: { id: string; role: string },
  data: Record<string, any>,
) => {
  const job = await getJob(id);
  assertOwnerOrAdmin(job, currentUser);
  return repo.update(id, await resolveJobPayload(data));
};

export const updateJobStatus = async (
  id: string,
  currentUser: { id: string; role: string },
  newStatus: string,
) => {
  const job = await getJob(id);
  assertOwnerOrAdmin(job, currentUser);

  const allowed = ALLOWED_TRANSITIONS[job.status];
  if (!allowed.includes(newStatus)) {
    throw new BadRequestError(
      `Cannot move job from ${job.status} to ${newStatus}`,
    );
  }

  const updated = await repo.updateStatus(id, newStatus);

  // Worker matching/notifications can be added here when that product flow is ready.

  return updated;
};

export const deleteJob = async (
  id: string,
  currentUser: { id: string; role: string },
) => {
  const job = await getJob(id);
  assertOwnerOrAdmin(job, currentUser);

  if (job.status !== "draft") {
    throw new BadRequestError(
      "Only draft jobs can be deleted — close active jobs instead",
    );
  }

  await repo.delete(id);
  return { deleted: true };
};

export const assignJobToRecruiter = async (
  id: string,
  newRecruiterUserId: string,
) => {
  await getJob(id);
  return repo.reassign(id, newRecruiterUserId);
};

export const listJobsByRecruiter = (postedBy: string) =>
  repo.listByPoster(postedBy);

export const isRecruiterAssignedToIndustry = async (
  recruiterUserId: string,
  industryId: number,
) => {
  const row = await repo.isRecruiterAssignedToIndustry(
    recruiterUserId,
    industryId,
  );
  return !!row;
};
