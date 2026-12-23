import { Router } from "express";
import {
  createTask,
  deleteTask,
  listTasks,
  updateTask,
} from "../controllers/taskController.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody, validateObjectId } from "../middleware/validate.js";
import { taskSchema, taskUpdateSchema } from "../validators/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/", listTasks);
router.post("/", validateBody(taskSchema), createTask);
router.put("/:id", validateObjectId("id"), validateBody(taskUpdateSchema), updateTask);
router.delete("/:id", validateObjectId("id"), deleteTask);

export default router;
