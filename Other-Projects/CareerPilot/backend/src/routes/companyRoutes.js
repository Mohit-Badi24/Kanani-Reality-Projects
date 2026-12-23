import { Router } from "express";
import {
  createCompany,
  deleteCompany,
  getCompany,
  listCompanies,
  updateCompany,
} from "../controllers/companyController.js";
import { requireAuth } from "../middleware/auth.js";
import { validateBody, validateObjectId } from "../middleware/validate.js";
import { companySchema, companyUpdateSchema } from "../validators/schemas.js";

const router = Router();

router.use(requireAuth);

router.get("/", listCompanies);
router.post("/", validateBody(companySchema), createCompany);
router.get("/:id", validateObjectId("id"), getCompany);
router.put("/:id", validateObjectId("id"), validateBody(companyUpdateSchema), updateCompany);
router.delete("/:id", validateObjectId("id"), deleteCompany);

export default router;
