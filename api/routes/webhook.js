import express from "express";
import { addJob } from "../services/jobStore.js";

const router = express.Router();

router.post("/github", (req, res) => {
  const { repository, ref } = req.body;

  if (!repository) return res.sendStatus(400);

  const job = addJob({
    repo: repository.clone_url,
    branch: ref?.replace("refs/heads/", "") || "main",
  });

  console.log(`New job queued:`, job);
  res.json({ queued: true, job });
});

export default router;
