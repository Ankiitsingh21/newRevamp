import { prisma } from "../../config/db";
import {
  Gender,
  JobType,
  ShiftType,
  WorkingDays,
  WorkingStatus,
} from "../../generated/prisma/client";

export interface CreateJobInput {
  description?: string;
  responsibilities?: string[];
  industryId: number;
  functionId?: number;
  jobRoleId: number;
  locationId: number;
  dailyWageMin?: number;
  dailyWageMax?: number;
  monthlyWageMin?: number;
  monthlyWageMax?: number;
  yearlyWageMin?: number;
  yearlyWageMax?: number;
  shiftType?: ShiftType;
  jobType?: JobType;
  headcountRequired: number;
  minExperienceMonths?: number;
  maxExperienceMonths?: number;
  freshersOnly?: boolean;
  gender: Gender;
  workingDays: WorkingDays;
  workingStatus?: WorkingStatus;
  skillIds?: number[];
  qualificationIds?: number[];
  benefitIds?: number[];
  assetIds?: number[];
}

export class JobRepository {
  private jobListInclude = {
    industry: true,
    location: true,
    function: true,
    jobRole: true,
    poster: {
      select: {
        id: true,
        email: true,
        recruiter: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    },
    skills: {
      include: {
        skill: true,
      },
    },
    qualifications: {
      include: {
        qualification: true,
      },
    },
    benefits: {
      include: {
        benefit: true,
      },
    },
    assets: {
      include: {
        asset: true,
      },
    },
    _count: {
      select: {
        applications: true,
      },
    },
  };

  private omitNullWorkingStatus<T extends Record<string, any> | null>(job: T) {
    if (job && job.workingStatus === null) delete job.workingStatus;
    return job;
  }

  private omitNullWorkingStatusMany<T extends Record<string, any>>(jobs: T[]) {
    return jobs.map((job) => this.omitNullWorkingStatus(job));
  }

  create(postedBy: string, data: CreateJobInput) {
    const { skillIds, qualificationIds, benefitIds, assetIds, ...rest } = data;

    return prisma.job
      .create({
        data: {
          ...rest,
          postedBy,
          skills: skillIds?.length
            ? {
                create: skillIds.map((skillId) => ({ skillId })),
              }
            : undefined,
          qualifications: qualificationIds?.length
            ? {
                create: qualificationIds.map((qualificationId) => ({
                  qualificationId,
                })),
              }
            : undefined,
          benefits: benefitIds?.length
            ? {
                create: benefitIds.map((benefitId) => ({ benefitId })),
              }
            : undefined,
          assets: assetIds?.length
            ? {
                create: assetIds.map((assetId) => ({ assetId })),
              }
            : undefined,
        },
        include: {
          ...this.jobListInclude,
        },
      })
      .then((job) => this.omitNullWorkingStatus(job));
  }

  findById(id: string) {
    return prisma.job
      .findUnique({
        where: { id },
        include: {
          ...this.jobListInclude,
        },
      })
      .then((job) => this.omitNullWorkingStatus(job));
  }

  // ✅ Fixed
  listActive() {
    return prisma.job
      .findMany({
        where: { status: "active" },
        orderBy: { createdAt: "desc" },
        include: {
          ...this.jobListInclude,
        },
      })
      .then((jobs) => this.omitNullWorkingStatusMany(jobs));
  }

  // ✅ Fixed
  listByPoster(postedBy: string) {
    return prisma.job
      .findMany({
        where: { postedBy },
        orderBy: { createdAt: "desc" },
        include: {
          ...this.jobListInclude,
        },
      })
      .then((jobs) => this.omitNullWorkingStatusMany(jobs));
  }

  // ✅ Fixed
  listAll() {
    return prisma.job
      .findMany({
        orderBy: { createdAt: "desc" },
        include: {
          ...this.jobListInclude,
        },
      })
      .then((jobs) => this.omitNullWorkingStatusMany(jobs));
  }

  update(id: string, data: Record<string, any>) {
    const {
      skillIds,
      qualificationIds,
      benefitIds,
      assetIds,
      title,
      requirements,
      benefits,
      benefitNames,
      assetNames,
      industryName,
      functionName,
      jobRoleName,
      wageMin,
      wageMax,
      wageType,
      ...rest
    } = data;

    return prisma.job
      .update({
        where: { id },
        data: {
          ...rest,
          skills: skillIds
            ? {
                deleteMany: {},
                create: skillIds.map((skillId: number) => ({ skillId })),
              }
            : undefined,
          qualifications: qualificationIds
            ? {
                deleteMany: {},
                create: qualificationIds.map((qualificationId: number) => ({
                  qualificationId,
                })),
              }
            : undefined,
          benefits: benefitIds
            ? {
                deleteMany: {},
                create: benefitIds.map((benefitId: number) => ({ benefitId })),
              }
            : undefined,
          assets: assetIds
            ? {
                deleteMany: {},
                create: assetIds.map((assetId: number) => ({ assetId })),
              }
            : undefined,
        },
        include: {
          ...this.jobListInclude,
        },
      })
      .then((job) => this.omitNullWorkingStatus(job));
  }

  updateStatus(id: string, status: string) {
    return prisma.job.update({
      where: { id },
      data: {
        status: status as any,
      },
    });
  }

  delete(id: string) {
    return prisma.job.delete({
      where: { id },
    });
  }

  reassign(id: string, postedBy: string) {
    return prisma.job.update({
      where: { id },
      data: {
        postedBy,
      },
    });
  }

  isRecruiterAssignedToIndustry(recruiterUserId: string, industryId: number) {
    return prisma.recruiterCategory.findFirst({
      where: {
        industryId,
        recruiter: {
          userId: recruiterUserId,
        },
      },
    });
  }
}
