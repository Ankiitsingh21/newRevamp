import express from "express";
import { body } from "express-validator";
import {
  requireAuth,
  requireRole,
  validateRequest,
} from "../../common/middlewares";
import * as ctrl from "./worker.controller";

const router = express.Router();

const workingStatusValidator = (bodyValue: any, { req }: any) => {
  if (req.body.workingStatus === "SERVING_NOTICE") {
    const days = Number(req.body.noticePeriodDays);
    if (!Number.isInteger(days) || days <= 0) {
      throw new Error("noticePeriodDays is required when serving notice");
    }
  }
  return true;
};

const profileValidators = [
  body("state").optional().isString().trim().notEmpty(),
  body("city").optional().isString().trim().notEmpty(),
  body("locality").optional().isString().trim().notEmpty(),
  body("dob").optional().isISO8601(),
  body("gender").optional().isString(),
  body("maritalStatus").optional().isIn(["SINGLE", "MARRIED", "DIVORCED"]),
  body("category").optional().isIn(["GEN", "OBC", "SC_ST"]),
  body("jobPreference").optional().isString(),
  body("isFresher").optional().isBoolean(),
  body("workingStatus")
    .optional()
    .isIn(["SERVING_NOTICE", "WORKING", "NOT_WORKING", "IMMEDIATE_JOINER"]),
  body("noticePeriodDays").optional().isInt({ min: 1 }),
  body("preferredIndustryIds").optional().isArray(),
  body("preferredIndustryIds.*").optional().isInt(),
  body("preferredLocationIds").optional().isArray(),
  body("preferredLocationIds.*").optional().isInt(),
  body().custom(workingStatusValidator),
];

const educationIdentityValidator = (bodyValue: any, { req }: any) => {
  const hasId = req.body.qualificationId !== undefined;
  const hasName = req.body.qualificationName !== undefined;
  if (!hasId && !hasName) {
    throw new Error("qualificationId or qualificationName is required");
  }
  if (hasName && req.body.level !== "ANY") {
    throw new Error("qualificationName is only allowed with level ANY");
  }
  return true;
};

const educationValidators = [
  body("qualificationId").optional().isInt(),
  body("qualificationName").optional().isString().trim().notEmpty(),
  body("level")
    .optional()
    .isIn(["TEN", "TWELVE", "DIPLOMA", "GRADUATE", "POST_GRADUATE", "ANY"]),
  body("institute").optional().isString(),
  body().custom(educationIdentityValidator),
];

const optionalEducationValidators = [
  body("qualificationId").optional().isInt(),
  body("qualificationName").optional().isString().trim().notEmpty(),
  body("level")
    .optional()
    .isIn(["TEN", "TWELVE", "DIPLOMA", "GRADUATE", "POST_GRADUATE", "ANY"]),
  body("institute").optional().isString(),
  body("qualificationName").custom((value, { req }) => {
    if (value !== undefined && req.body.level !== "ANY") {
      throw new Error("qualificationName is only allowed with level ANY");
    }
    return true;
  }),
];

// ───────────── Profile (own, worker only) ─────────────
router.post(
  "/profile",
  requireAuth,
  requireRole("worker"),
  profileValidators,
  validateRequest,
  ctrl.createProfile,
);
router.get("/profile", requireAuth, requireRole("worker"), ctrl.getOwnProfile);
router.patch(
  "/profile",
  requireAuth,
  requireRole("worker"),
  profileValidators,
  validateRequest,
  ctrl.updateProfile,
);

// ───────────── Education ─────────────
router.post(
  "/education",
  requireAuth,
  requireRole("worker"),
  educationValidators,
  validateRequest,
  ctrl.addEducation,
);
router.patch(
  "/education/:id",
  requireAuth,
  requireRole("worker"),
  optionalEducationValidators,
  validateRequest,
  ctrl.updateEducation,
);
router.delete(
  "/education/:id",
  requireAuth,
  requireRole("worker"),
  ctrl.deleteEducation,
);

// ───────────── Experience ─────────────
router.post(
  "/experience",
  requireAuth,
  requireRole("worker"),
  [
    body("companyName").notEmpty(),
    body("jobTitle").notEmpty(),
    body("fromDate").notEmpty().withMessage("fromDate is required"),
  ],
  validateRequest,
  ctrl.addExperience,
);
router.patch(
  "/experience/:id",
  requireAuth,
  requireRole("worker"),
  ctrl.updateExperience,
);
router.delete(
  "/experience/:id",
  requireAuth,
  requireRole("worker"),
  ctrl.deleteExperience,
);

// ───────────── Recruiter/Admin search ─────────────
router.get(
  "/search",
  requireAuth,
  requireRole("recruiter", "super_admin"),
  ctrl.searchWorkers,
);
router.get(
  "/:id",
  requireAuth,
  requireRole("recruiter", "super_admin"),
  ctrl.getWorkerById,
);

router.get(
  "/by-user/:userId",
  requireAuth,
  requireRole("recruiter", "super_admin"),
  ctrl.getWorkerByUserId,
);

export default router;
