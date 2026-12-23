import { Router } from "express";
import {
  createApplication,
  deleteApplication,
  getApplication,
  listApplications,
  updateApplication,
  updateApplicationStatus,
} from "../controllers/applicationController.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody, validateObjectId } from "../middleware/validate.js";
import {
  applicationSchema,
  applicationStatusSchema,
  applicationUpdateSchema,
} from "../validators/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/", listApplications);
router.post("/", validateBody(applicationSchema), createApplication);
router.get("/:id", validateObjectId("id"), getApplication);
router.put("/:id", validateObjectId("id"), validateBody(applicationUpdateSchema), updateApplication);
router.patch(
  "/:id/status",
  validateObjectId("id"),
  validateBody(applicationStatusSchema),
  updateApplicationStatus
);
router.delete("/:id", validateObjectId("id"), deleteApplication);

export default router;
