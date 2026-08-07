import { getDatabase } from "./database.js";
import { jobEvents } from "./events.js";

const asJob = (row) => row && ({
  id: row.id, repo: row.repo, repositoryFullName: row.repository_full_name, branch: row.branch,
  commit: row.commit_sha, status: row.status, createdAt: row.created_at, startedAt: row.started_at,
  finishedAt: row.finished_at, ownerLogin: row.owner_login, triggeredByLogin: row.triggered_by_login,
  retryOf: row.retry_of, logCount: Number(row.log_count || 0),
});

const jobSelect = "SELECT j.*, COUNT(l.id) AS log_count FROM jobs j LEFT JOIN logs l ON l.job_id=j.id";
const visibleClause = "j.triggered_by_login=? OR EXISTS (SELECT 1 FROM team_repositories tr JOIN team_memberships tm ON tm.team_id=tr.team_id WHERE tr.repository_full_name=j.repository_full_name AND tm.github_login=?)";

export async function initializeStore() { getDatabase(); }

export async function addJob({ repo, repositoryFullName = null, branch, commit, ownerLogin = null, triggeredByLogin = null, retryOf = null }) {
  const db = getDatabase();
  const now = new Date().toISOString();
  const result = db.prepare("INSERT INTO jobs (repo,repository_full_name,branch,commit_sha,status,created_at,owner_login,triggered_by_login,retry_of) VALUES (?,?,?,?,'queued',?,?,?,?)").run(repo, repositoryFullName, branch, commit || null, now, ownerLogin, triggeredByLogin, retryOf);
  const job = asJob(db.prepare("SELECT j.*, 0 AS log_count FROM jobs j WHERE id=?").get(result.lastInsertRowid));
  jobEvents.emit("job", { type: "queued", job });
  return job;
}

export async function getAllJobs(login) {
  return getDatabase().prepare(`${jobSelect} WHERE ${visibleClause} GROUP BY j.id ORDER BY j.id DESC`).all(login, login).map(asJob);
}

export async function getJobForUser(id, login) {
  return asJob(getDatabase().prepare(`${jobSelect} WHERE j.id=? AND (${visibleClause}) GROUP BY j.id`).get(id, login, login));
}

export async function getNextJob() {
  const db = getDatabase();
  db.exec("BEGIN IMMEDIATE");
  try {
    const job = db.prepare("SELECT * FROM jobs WHERE status='queued' ORDER BY id LIMIT 1").get();
    if (!job) { db.exec("COMMIT"); return null; }
    const startedAt = new Date().toISOString();
    db.prepare("UPDATE jobs SET status='running', started_at=? WHERE id=?").run(startedAt, job.id);
    db.exec("COMMIT");
    const started = asJob({ ...job, status: "running", started_at: startedAt });
    jobEvents.emit("job", { type: "running", job: started });
    return started;
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}

export async function finishJob(id, status) {
  if (!["done", "failed"].includes(status)) throw new Error("Invalid job status");
  const db = getDatabase();
  const result = db.prepare("UPDATE jobs SET status=?, finished_at=? WHERE id=? AND status='running'").run(status, new Date().toISOString(), id);
  const job = result.changes ? asJob(db.prepare(`${jobSelect} WHERE j.id=? GROUP BY j.id`).get(id)) : null;
  if (job) jobEvents.emit("job", { type: status, job });
  return job;
}

export async function retryJob(id, login) {
  const current = await getJobForUser(id, login);
  if (!current) return null;
  if (current.status !== "failed") throw new Error("Only failed jobs can be retried");
  return addJob({ repo: current.repo, repositoryFullName: current.repositoryFullName, branch: current.branch, commit: current.commit, ownerLogin: current.ownerLogin, triggeredByLogin: login, retryOf: current.id });
}

export async function appendLog(id, line) {
  if (typeof line !== "string" || !line.trim()) throw new Error("Log line must be a non-empty string");
  const db = getDatabase();
  if (!db.prepare("SELECT 1 FROM jobs WHERE id=?").get(id)) return null;
  const event = { timestamp: new Date().toISOString(), line: line.slice(0, 8000) };
  db.prepare("INSERT INTO logs (job_id,timestamp,line) VALUES (?,?,?)").run(id, event.timestamp, event.line);
  db.prepare("DELETE FROM logs WHERE id IN (SELECT id FROM logs WHERE job_id=? ORDER BY id DESC LIMIT -1 OFFSET 2000)").run(id);
  jobEvents.emit(`log:${id}`, event);
  return true;
}

export async function getLogs(id) {
  const db = getDatabase();
  if (!db.prepare("SELECT 1 FROM jobs WHERE id=?").get(id)) return null;
  return db.prepare("SELECT timestamp,line FROM logs WHERE job_id=? ORDER BY id").all(id);
}
