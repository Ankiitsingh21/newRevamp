import express from "express";
import { body } from "express-validator";
import {
  loadCurrentUser,
  requireAuth,
  requireRole,
  validateRequest,
} from "../../common/middlewares";
import * as ctrl from "./job.controller";

const router = express.Router();

const wagePairValidator = (bodyValue: any, { req }: any) => {
  const pairs = [
    ["dailyWageMin", "dailyWageMax"],
    ["monthlyWageMin", "monthlyWageMax"],
    ["yearlyWageMin", "yearlyWageMax"],
  ];

  let completePairs = 0;
  for (const [minKey, maxKey] of pairs) {
    const hasMin = req.body[minKey] !== undefined;
    const hasMax = req.body[maxKey] !== undefined;
    if (hasMin !== hasMax) {
      throw new Error(`${minKey} and ${maxKey} must be provided together`);
    }
    if (hasMin && hasMax) {
      completePairs++;
      if (Number(req.body[minKey]) > Number(req.body[maxKey])) {
        throw new Error(`${minKey} must be less than or equal to ${maxKey}`);
      }
    }
  }

  if (!completePairs) {
    throw new Error("At least one complete wage range is required");
  }
  return true;
};

const optionalWagePairValidator = (bodyValue: any, { req }: any) => {
  const pairs = [
    ["dailyWageMin", "dailyWageMax"],
    ["monthlyWageMin", "monthlyWageMax"],
    ["yearlyWageMin", "yearlyWageMax"],
  ];

  for (const [minKey, maxKey] of pairs) {
    const hasMin = req.body[minKey] !== undefined;
    const hasMax = req.body[maxKey] !== undefined;
    if (hasMin !== hasMax) {
      throw new Error(`${minKey} and ${maxKey} must be provided together`);
    }
    if (
      hasMin &&
      hasMax &&
      Number(req.body[minKey]) > Number(req.body[maxKey])
    ) {
      throw new Error(`${minKey} must be less than or equal to ${maxKey}`);
    }
  }
  return true;
};

const fresherExperienceValidator = (bodyValue: any, { req }: any) => {
  if (req.body.freshersOnly === true || req.body.freshersOnly === "true") {
    if (
      req.body.minExperienceMonths !== undefined ||
      req.body.maxExperienceMonths !== undefined
    ) {
      throw new Error(
        "Experience fields are not allowed for freshersOnly jobs",
      );
    }
    return true;
  }

  if (req.body.minExperienceMonths === undefined) {
    throw new Error(
      "minExperienceMonths is required unless freshersOnly is true",
    );
  }
  return true;
};

const createJobValidators = [
  body("industryId").optional().isInt(),
  body("industryName").optional().isString().trim().notEmpty(),
  body("jobRoleId").optional().isInt(),
  body("jobRoleName").notEmpty().withMessage("jobRoleName is required"),
  body("locationId").isInt(),
  body("headcountRequired").isInt({ min: 1 }),
  body("gender").isIn(["MALE", "FEMALE", "ANY"]),
  body("workingDays").isIn(["FIVE_DAYS", "SIX_DAYS"]),
  body("workingStatus")
    .optional()
    .isIn(["SERVING_NOTICE", "WORKING", "NOT_WORKING", "IMMEDIATE_JOINER"]),
  body("freshersOnly").optional().isBoolean(),
  body("minExperienceMonths").optional().isInt({ min: 0 }),
  body("maxExperienceMonths").optional().isInt({ min: 0 }),
  body("benefitNames").optional().isArray(),
  body("assetNames").optional().isArray(),
  body("skillIds").optional().isArray(),
  body("qualificationIds").optional().isArray(),
  body().custom(fresherExperienceValidator),
  body().custom(wagePairValidator),
];

const updateJobValidators = [
  body("industryId").optional().isInt(),
  body("industryName").optional().isString().trim().notEmpty(),
  body("jobRoleId").optional().isInt(),
  body("jobRoleName").optional().isString().trim().notEmpty(),
  body("locationId").optional().isInt(),
  body("headcountRequired").optional().isInt({ min: 1 }),
  body("gender").optional().isIn(["MALE", "FEMALE", "ANY"]),
  body("workingDays").optional().isIn(["FIVE_DAYS", "SIX_DAYS"]),
  body("workingStatus")
    .optional()
    .isIn(["SERVING_NOTICE", "WORKING", "NOT_WORKING", "IMMEDIATE_JOINER"]),
  body("freshersOnly").optional().isBoolean(),
  body("minExperienceMonths").optional().isInt({ min: 0 }),
  body("maxExperienceMonths").optional().isInt({ min: 0 }),
  body("benefitNames").optional().isArray(),
  body("assetNames").optional().isArray(),
  body("skillIds").optional().isArray(),
  body("qualificationIds").optional().isArray(),
  body().custom(optionalWagePairValidator),
];

// ───────────── Create job (recruiter or super_admin) ─────────────
router.post(
  "/",
  requireAuth,
  requireRole("recruiter", "super_admin"),
  createJobValidators,
  validateRequest,
  ctrl.createJob,
);

// ───────────── List (role-aware) ─────────────
router.get("/", loadCurrentUser, ctrl.listJobs);

// ───────────── Single job ─────────────
router.get("/:id", loadCurrentUser, ctrl.getJob);

// ───────────── Edit (owner recruiter or admin) ─────────────
router.patch(
  "/:id",
  requireAuth,
  requireRole("recruiter", "super_admin"),
  updateJobValidators,
  validateRequest,
  ctrl.updateJob,
);

// ───────────── Status transitions ─────────────
router.patch(
  "/:id/status",
  requireAuth,
  requireRole("recruiter", "super_admin"),
  [body("status").isIn(["draft", "active", "closed"])],
  validateRequest,
  ctrl.updateJobStatus,
);

// ───────────── Delete (draft only) ─────────────
router.delete(
  "/:id",
  requireAuth,
  requireRole("recruiter", "super_admin"),
  ctrl.deleteJob,
);

// ───────────── Admin reassigns job to a different recruiter ─────────────
router.patch(
  "/:id/assign",
  requireAuth,
  requireRole("super_admin"),
  [body("recruiterUserId").notEmpty()],
  validateRequest,
  ctrl.assignJob,
);

// NOTE: the old `/internal/by-recruiter/:userId` and `/internal/:id`
// routes are gone. They existed only so Admin/Application Services could
// fetch job data over an unauthenticated internal HTTP call. In the
// monolith, application.service and admin.service just import
// job.service / job.repository directly — no network hop, and no
// unauthenticated surface to worry about.

export default router;
