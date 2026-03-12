import express from "express";
import { getNextJob, markRunning, markDone, markFailed, getAllJobs } from "../services/jobStore.js";

const router = express.Router();

router.get("/", (req, res) => {
  res.json(getAllJobs());
});

router.get("/next", (req, res) => {
  const job = getNextJob();
  if (!job) return res.json(null);
  markRunning(job.id);
  res.json(job);
});

router.post("/:id/done", (req, res) => {
  markDone(parseInt(req.params.id));
  res.sendStatus(200);
});

router.post("/:id/failed", (req, res) => {
  markFailed(parseInt(req.params.id));
  res.sendStatus(200);
});

export default router;
