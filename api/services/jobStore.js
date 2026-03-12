let nextId = 1;
const jobs = [];

export function addJob({ repo, branch }) {
  const job = { id: nextId++, repo, branch, status: "queued" };
  jobs.push(job);
  return job;
}

export function getAllJobs() {
  return jobs;
}

export function getNextJob() {
  return jobs.find(j => j.status === "queued");
}

export function markRunning(id) {
  const job = jobs.find(j => j.id === id);
  if (job) job.status = "running";
}

export function markDone(id) {
  const job = jobs.find(j => j.id === id);
  if (job) job.status = "done";
}

export function markFailed(id) {
  const job = jobs.find(j => j.id === id);
  if (job) job.status = "failed";
}
