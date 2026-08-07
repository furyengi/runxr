import express from "express";
import { finishJob, getNextJob, getAllJobs, retryJob } from "../services/jobStore.js";
import { requireRunnerToken } from "../services/config.js";
import { notifyJobFinished } from "../services/notifications.js";
import { requireUser } from "../services/session.js";
import { recordAudit } from "../services/audit.js";

const router = express.Router();

router.get("/", requireUser, async (req, res, next) => {
  try { res.json(await getAllJobs(req.user.login)); } catch (error) { next(error); }
});

router.post("/:id/retry", requireUser, async (req, res, next) => {
  try {
    const job = await retryJob(Number(req.params.id), req.user.login);
    if (!job) return res.sendStatus(404);
    recordAudit({ actorLogin: req.user.login, action: "job.retried", resourceType: "job", resourceId: String(job.id), details: { retryOf: Number(req.params.id) }, ip: req.ip });
    return res.status(202).json(job);
  } catch (error) { return res.status(400).json({ error: error.message }); }
});

router.get("/next", requireRunnerToken, async (_req, res, next) => {
  try { res.json(await getNextJob()); } catch (error) { next(error); }
});

router.post("/:id/:status", requireRunnerToken, async (req, res, next) => {
  try {
    if (!["done", "failed"].includes(req.params.status)) return res.status(400).json({ error: "Invalid job status" });
    const job = await finishJob(Number(req.params.id), req.params.status);
    if (job) await notifyJobFinished(job);
    return job ? res.json(job) : res.sendStatus(404);
  } catch (error) { return next(error); }
});

export default router;
