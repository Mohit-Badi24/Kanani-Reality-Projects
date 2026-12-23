import { Router } from "express";
import {
  createPrepQuestion,
  deletePrepQuestion,
  listPrepQuestions,
  updatePrepQuestion,
} from "../controllers/prepController.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody, validateObjectId } from "../middleware/validate.js";
import {
  prepQuestionSchema,
  prepQuestionUpdateSchema,
} from "../validators/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/", listPrepQuestions);
router.post("/", validateBody(prepQuestionSchema), createPrepQuestion);
router.put(
  "/:id",
  validateObjectId("id"),
  validateBody(prepQuestionUpdateSchema),
  updatePrepQuestion
);
router.delete("/:id", validateObjectId("id"), deletePrepQuestion);

export default router;
