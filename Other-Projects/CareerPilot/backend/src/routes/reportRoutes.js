import { Router } from "express";
import {
  exportApplicationsCsv,
  exportReportCsv,
  getReports,
} from "../controllers/reportController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);
router.get("/", getReports);
router.get("/export/applications", exportApplicationsCsv);
router.get("/export/summary", exportReportCsv);

export default router;
