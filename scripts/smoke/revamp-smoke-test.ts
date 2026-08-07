import "dotenv/config";

import { prisma } from "../../src/config/db";

const baseUrl = process.env.SMOKE_BASE_URL || "http://localhost:3000/api";
const stamp = Date.now();

type SmokeRecord = {
  label: string;
  request: {
    method: string;
    path: string;
    body?: unknown;
  };
  response: {
    status: number;
    body: unknown;
  };
};

const records: SmokeRecord[] = [];
let smokeValues: Record<string, unknown> = {};
let assertions: Record<string, unknown> = {};

const request = async (
  label: string,
  method: string,
  path: string,
  body?: unknown,
  token?: string,
) => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const parsed = text ? JSON.parse(text) : null;

  records.push({
    label,
    request: { method, path, body },
    response: { status: response.status, body: parsed },
  });

  return { status: response.status, body: parsed };
};

const assertOk = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

const main = async () => {
  const location = await prisma.location.findFirst({
    where: { isActive: true },
    orderBy: { id: "asc" },
  });
  const diploma = await prisma.qualification.findFirst({
    where: { level: "DIPLOMA", isActive: true },
    orderBy: { id: "asc" },
  });

  assertOk(location, "No active location found for smoke test");
  assertOk(diploma, "No active DIPLOMA qualification found for smoke test");

  const recruiterEmail = `smoke-recruiter-${stamp}@example.com`;
  const recruiterPassword = `Smoke-${stamp}`;
  const recruiterPhone = `91${String(stamp).slice(-10)}`;
  const workerEmail = `smoke-worker-${stamp}@example.com`;
  const workerPassword = `Worker-${stamp}`;
  const workerPhone = `98${String(stamp).slice(-10)}`;
  const jobRoleName = `Smoke Role ${stamp}`;
  const benefitName = `Smoke Benefit ${stamp}`;
  smokeValues = {
    recruiterEmail,
    recruiterPassword,
    workerEmail,
    workerPassword,
    locationId: location!.id,
    diplomaQualificationId: diploma!.id,
    jobRoleName,
    benefitName,
  };

  const adminLogin = await request("admin login", "POST", "/auth/login", {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });
  const adminToken = adminLogin.body?.data?.token;
  assertOk(adminToken, "Admin login did not return a token");

  const createRecruiter = await request(
    "create recruiter without industryIds",
    "POST",
    "/admin/recruiters",
    {
      name: "Smoke Recruiter",
      email: recruiterEmail,
      phone: recruiterPhone,
      password: recruiterPassword,
    },
    adminToken,
  );
  assertOk(createRecruiter.status < 300, "Recruiter creation failed");

  const recruiterLogin = await request(
    "recruiter login",
    "POST",
    "/auth/login",
    {
      email: recruiterEmail,
      password: recruiterPassword,
    },
  );
  const recruiterToken = recruiterLogin.body?.data?.token;
  assertOk(recruiterToken, "Recruiter login did not return a token");

  const createJob = await request(
    "create freshersOnly job with one wage pair and new role/benefit",
    "POST",
    "/jobs",
    {
      description: "Smoke test job post",
      responsibilities: ["Pack verified orders"],
      industryName: `Smoke Industry ${stamp}`,
      functionName: `Smoke Function ${stamp}`,
      jobRoleName,
      locationId: location!.id,
      dailyWageMin: 500,
      dailyWageMax: 700,
      shiftType: "day",
      jobType: "full_time",
      headcountRequired: 2,
      freshersOnly: true,
      gender: "ANY",
      workingDays: "FIVE_DAYS",
      benefitNames: [benefitName],
    },
    recruiterToken,
  );
  assertOk(createJob.status < 300, "Job creation failed");

  const job = createJob.body?.data;
  const role = await prisma.jobRole.findFirst({ where: { name: jobRoleName } });
  const benefit = await prisma.benefit.findUnique({
    where: { name: benefitName },
  });
  const linkedBenefit =
    job?.id && benefit
      ? await prisma.jobBenefit.findUnique({
          where: {
            jobId_benefitId: { jobId: job.id, benefitId: benefit.id },
          },
        })
      : null;

  const workerRegister = await request(
    "worker register",
    "POST",
    "/auth/worker/register",
    {
      email: workerEmail,
      name: "Smoke Worker",
      password: workerPassword,
      phone: workerPhone,
    },
  );
  assertOk(workerRegister.status < 300, "Worker registration failed");

  const workerVerify = await request(
    "worker verify otp",
    "POST",
    "/auth/worker/verify-otp",
    {
      phone: workerPhone,
      otp: workerRegister.body?.data?.devOtp,
    },
  );
  const workerToken = workerVerify.body?.data?.token;
  assertOk(workerToken, "Worker OTP verification did not return a token");

  const workerProfile = await request(
    "worker update registration-created profile",
    "PATCH",
    "/worker/profile",
    {
      name: "Smoke Worker",
      phone: workerPhone,
      jobPreference: "Smoke preference",
    },
    workerToken,
  );
  assertOk(workerProfile.status < 300, "Worker profile update failed");

  const diplomaEducation = await request(
    "worker add DIPLOMA education without institute",
    "POST",
    "/worker/education",
    {
      qualificationId: diploma!.id,
      level: "DIPLOMA",
      passoutYear: 2025,
    },
    workerToken,
  );
  assertOk(
    diplomaEducation.status === 400,
    "DIPLOMA education without institute did not return 400",
  );

  assertions = {
    createRecruiterStatus: createRecruiter.status,
    createJobStatus: createJob.status,
    jobHasTitleKey: Object.prototype.hasOwnProperty.call(job ?? {}, "title"),
    jobRoleRow: role && { id: role.id, name: role.name },
    benefitRow: benefit && { id: benefit.id, name: benefit.name },
    jobBenefitLinked: !!linkedBenefit,
    workerProfileStatus: workerProfile.status,
    diplomaEducationStatus: diplomaEducation.status,
  };
};

main()
  .catch((err) => {
    assertions.error = err instanceof Error ? err.message : String(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    console.log(
      JSON.stringify(
        {
          smokeValues,
          assertions,
          records,
        },
        null,
        2,
      ),
    );
    await prisma.$disconnect();
  });
