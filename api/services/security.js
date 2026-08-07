import crypto from "node:crypto";
import { config } from "./config.js";

export function verifyGitHubSignature(rawBody, signature) {
  if (!config.webhookSecret || !rawBody || !signature?.startsWith("sha256=")) return false;
  const expected = `sha256=${crypto.createHmac("sha256", config.webhookSecret).update(rawBody).digest("hex")}`;
  const actual = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  return actual.length === expectedBuffer.length && crypto.timingSafeEqual(actual, expectedBuffer);
}

export function validateGitHubRepository(cloneUrl) {
  try {
    const url = new URL(cloneUrl);
    if (url.protocol !== "https:" || url.hostname !== "github.com" || url.username || url.password) return null;
    const [owner, repository] = url.pathname.replace(/^\//, "").replace(/\.git$/, "").split("/");
    if (!owner || !repository || url.pathname.split("/").filter(Boolean).length !== 2) return null;
    if (config.allowedOwners.size && !config.allowedOwners.has(owner)) return null;
    return { owner, repository, cloneUrl: `https://github.com/${owner}/${repository}.git` };
  } catch {
    return null;
  }
}

export function normalizeBranch(ref) {
  const branch = (ref || "refs/heads/main").replace(/^refs\/heads\//, "");
  return /^[A-Za-z0-9._/-]{1,255}$/.test(branch) && !branch.includes("..") ? branch : null;
}
