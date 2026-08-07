import express from "express";
import path from "path";
import { fileURLToPath } from "url";

try {
  process.loadEnvFile(".env");
} catch {
  // Production deployments normally provide environment variables directly.
}

const [jobsRoute, webhookRoute, logsRoute, authRoute, teamsRoute, repositoriesRoute, notificationsRoute, auditRoute] = await Promise.all([
  import("./api/routes/jobs.js").then((module) => module.default),
  import("./api/routes/webhook.js").then((module) => module.default),
  import("./api/routes/logs.js").then((module) => module.default),
  import("./api/routes/auth.js").then((module) => module.default),
  import("./api/routes/teams.js").then((module) => module.default),
  import("./api/routes/repositories.js").then((module) => module.default),
  import("./api/routes/notifications.js").then((module) => module.default),
  import("./api/routes/audit.js").then((module) => module.default),
]);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set("trust proxy", 1);
const windows = new Map();
app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin", "Permissions-Policy": "camera=(), microphone=(), geolocation=()" });
  const now = Date.now(), key = `${req.ip}:${req.path.startsWith("/webhook") ? "webhook" : "api"}`;
  const current = windows.get(key) || { startedAt: now, count: 0 };
  if (now - current.startedAt > 60_000) { current.startedAt = now; current.count = 0; }
  current.count += 1; windows.set(key, current);
  const limit = req.path.startsWith("/webhook") ? 120 : 300;
  if (current.count > limit) return res.status(429).json({ error: "Too many requests. Try again shortly." });
  return next();
});
app.use(express.json({
  limit: "1mb",
  verify: (req, _res, buffer) => {
    req.rawBody = buffer;
  },
}));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "runxr-api" });
});

app.use("/jobs", jobsRoute);
app.use("/webhook", webhookRoute);
app.use("/logs", logsRoute);
app.use("/auth", authRoute);
app.use("/teams", teamsRoute);
app.use("/repositories", repositoriesRoute);
app.use("/notifications", notificationsRoute);
app.use("/audit", auditRoute);

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "runxr-landing.html"));
});
app.get("/dashboard", (_req, res) => res.sendFile(path.join(__dirname, "dashboard.html")));
app.get("/docs", (_req, res) => res.sendFile(path.join(__dirname, "docs.html")));
app.get("/README.md", (_req, res) => res.type("text/plain; charset=utf-8").sendFile(path.join(__dirname, "README.md")));

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`Runxr API running on :${port}`));
