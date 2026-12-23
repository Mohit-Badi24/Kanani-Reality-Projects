import { Router } from "express";
import {
  changePassword,
  getProfile,
  updateProfile,
} from "../controllers/profileController.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { changePasswordSchema, updateProfileSchema } from "../validators/schemas.js";

const router = Router();

router.use(requireAuth);
router.get("/", getProfile);
router.put("/", validateBody(updateProfileSchema), updateProfile);
router.patch("/password", validateBody(changePasswordSchema), changePassword);

export default router;
