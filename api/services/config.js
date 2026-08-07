import path from "node:path";

export const config = {
  databaseFile: process.env.RUNXR_DATABASE_FILE || path.resolve("data", "runxr.sqlite"),
  webhookSecret: process.env.RUNXR_WEBHOOK_SECRET || "",
  runnerToken: process.env.RUNXR_RUNNER_TOKEN || "",
  sessionSecret: process.env.RUNXR_SESSION_SECRET || "",
  githubClientId: process.env.RUNXR_GITHUB_CLIENT_ID || "",
  githubClientSecret: process.env.RUNXR_GITHUB_CLIENT_SECRET || "",
  githubCallbackUrl: process.env.RUNXR_GITHUB_CALLBACK_URL || "http://localhost:4000/auth/github/callback",
  slackWebhookUrl: process.env.RUNXR_SLACK_WEBHOOK_URL || "",
  resendApiKey: process.env.RUNXR_RESEND_API_KEY || "",
  notificationEmail: process.env.RUNXR_NOTIFICATION_EMAIL || "",
  tokenEncryptionKey: process.env.RUNXR_TOKEN_ENCRYPTION_KEY || "",
  publicUrl: process.env.RUNXR_PUBLIC_URL || "",
  allowedOwners: new Set(
    (process.env.RUNXR_ALLOWED_OWNERS || "").split(",").map((owner) => owner.trim()).filter(Boolean),
  ),
};

export function requireRunnerToken(req, res, next) {
  if (!config.runnerToken) {
    return res.status(503).json({ error: "Runner access is not configured" });
  }
  if (req.get("x-runxr-runner-token") !== config.runnerToken) {
    return res.status(401).json({ error: "Unauthorized runner" });
  }
  return next();
}
