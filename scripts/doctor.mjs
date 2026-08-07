import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

try { process.loadEnvFile(".env"); } catch { /* setup has not run yet */ }

const required = ["RUNXR_WEBHOOK_SECRET", "RUNXR_RUNNER_TOKEN", "RUNXR_SESSION_SECRET"];
const missing = required.filter((key) => !process.env[key] || process.env[key].startsWith("replace-with-"));
const hasDedicatedEncryptionKey = Boolean(process.env.RUNXR_TOKEN_ENCRYPTION_KEY && !process.env.RUNXR_TOKEN_ENCRYPTION_KEY.startsWith("replace-with-"));
const hasOAuth = Boolean(process.env.RUNXR_GITHUB_CLIENT_ID && process.env.RUNXR_GITHUB_CLIENT_SECRET);
const databaseDirectory = path.resolve("data");
const docker = spawnSync("docker", ["--version"], { encoding: "utf8" });

console.log(`Node.js: ${process.version}`);
console.log(`Configuration: ${missing.length ? `missing ${missing.join(", ")}` : "ready"}`);
console.log(`Token encryption: ${hasDedicatedEncryptionKey ? "dedicated key configured" : "using session-secret fallback"}`);
console.log(`GitHub OAuth: ${hasOAuth ? "configured" : "not configured"}`);
console.log(`Public URL: ${process.env.RUNXR_PUBLIC_URL || "not configured"}`);
console.log(`Docker: ${docker.status === 0 ? docker.stdout.trim() : "not available (host runner only)"}`);
console.log(`Database directory: ${fs.existsSync(databaseDirectory) ? "ready" : "created on first server start"}`);

if (missing.length) process.exitCode = 1;
