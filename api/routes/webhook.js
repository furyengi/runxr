import express from "express";
import { addJob } from "../services/jobStore.js";
import { verifyGitHubSignature, validateGitHubRepository, normalizeBranch } from "../services/security.js";
import { getDatabase } from "../services/database.js";
import { recordAudit } from "../services/audit.js";

const router = express.Router();

router.post("/github", async (req, res, next) => {
  const { repository, ref } = req.body;

  if (!verifyGitHubSignature(req.rawBody, req.get("x-hub-signature-256"))) {
    return res.status(401).json({ error: "Invalid GitHub webhook signature" });
  }
  const repositoryInfo = validateGitHubRepository(repository?.clone_url);
  const branch = normalizeBranch(ref);
  if (!repositoryInfo || !branch) return res.status(400).json({ error: "Unsupported repository or branch" });
  const fullName = `${repositoryInfo.owner}/${repositoryInfo.repository}`;
  const connection = getDatabase().prepare("SELECT github_login FROM connected_repositories WHERE full_name = ? ORDER BY connected_at LIMIT 1").get(fullName);
  if (!connection) {
    return res.status(403).json({ error: "Repository is not connected to Runxr" });
  }

  try {
    const job = await addJob({ repo: repositoryInfo.cloneUrl, repositoryFullName: fullName, branch, commit: req.body.after, ownerLogin: repository?.owner?.login || null, triggeredByLogin: connection.github_login });
    recordAudit({ actorLogin: connection.github_login, action: "job.queued", resourceType: "job", resourceId: String(job.id), details: { repository: fullName, branch }, ip: req.ip });
    console.log(`New job queued: ${job.id}`);
    return res.status(202).json({ queued: true, job });
  } catch (error) {
    return next(error);
  }
});

export default router;
