import { config } from "./config.js";

export async function notifyJobFinished(job) {
  const message = `Runxr job #${job.id} ${job.status}: ${job.repo} (${job.branch})`;
  const tasks = [];
  if (config.slackWebhookUrl) tasks.push(fetch(config.slackWebhookUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: message }) }));
  if (config.resendApiKey && config.notificationEmail) tasks.push(fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${config.resendApiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: "Runxr <onboarding@resend.dev>", to: [config.notificationEmail], subject: `Runxr ${job.status}: #${job.id}`, text: message }) }));
  await Promise.allSettled(tasks);
}
