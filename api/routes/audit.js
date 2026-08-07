import express from "express";
import { listAudit } from "../services/audit.js";
import { requireUser } from "../services/session.js";

const router = express.Router();
router.get("/", requireUser, (req, res) => res.json(listAudit(req.user.login)));
export default router;
