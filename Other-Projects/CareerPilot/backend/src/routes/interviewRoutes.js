import { Router } from "express";
import {
  createInterview,
  deleteInterview,
  getInterview,
  listInterviews,
  updateInterview,
} from "../controllers/interviewController.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody, validateObjectId } from "../middleware/validate.js";
import { interviewSchema, interviewUpdateSchema } from "../validators/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/", listInterviews);
router.post("/", validateBody(interviewSchema), createInterview);
router.get("/:id", validateObjectId("id"), getInterview);
router.put("/:id", validateObjectId("id"), validateBody(interviewUpdateSchema), updateInterview);
router.delete("/:id", validateObjectId("id"), deleteInterview);

export default router;
