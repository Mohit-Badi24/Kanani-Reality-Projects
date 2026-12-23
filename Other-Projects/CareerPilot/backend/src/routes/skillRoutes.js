import { Router } from "express";
import {
  createSkill,
  deleteSkill,
  listSkills,
  updateSkill,
} from "../controllers/skillController.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody, validateObjectId } from "../middleware/validate.js";
import { skillSchema, skillUpdateSchema } from "../validators/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/", listSkills);
router.post("/", validateBody(skillSchema), createSkill);
router.put("/:id", validateObjectId("id"), validateBody(skillUpdateSchema), updateSkill);
router.delete("/:id", validateObjectId("id"), deleteSkill);

export default router;
