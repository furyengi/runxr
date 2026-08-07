import crypto from "node:crypto";
import express from "express";
import { config } from "../services/config.js";
import { getDatabase } from "../services/database.js";
import { readSession } from "../services/session.js";
import { saveGithubToken } from "../services/githubTokens.js";
import { recordAudit } from "../services/audit.js";

const router = express.Router();
const pendingStates = new Set();

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function sign(value) {
  return crypto.createHmac("sha256", config.sessionSecret).update(value).digest("base64url");
}

function configured() {
  return Boolean(config.githubClientId && config.githubClientSecret && config.sessionSecret);
}

router.get("/github", (_req, res) => {
  if (!configured()) return res.status(503).json({ error: "GitHub OAuth is not configured" });
  const state = crypto.randomBytes(32).toString("base64url");
  pendingStates.add(state);
  const authorizationUrl = new URL("https://github.com/login/oauth/authorize");
  authorizationUrl.searchParams.set("client_id", config.githubClientId);
  authorizationUrl.searchParams.set("redirect_uri", config.githubCallbackUrl);
  authorizationUrl.searchParams.set("state", state);
  authorizationUrl.searchParams.set("scope", "read:user repo");
  res.redirect(authorizationUrl.toString());
});

router.get("/github/callback", async (req, res, next) => {
  try {
    const { code, state } = req.query;
    if (typeof code !== "string" || typeof state !== "string" || !pendingStates.delete(state)) {
      return res.status(400).send("Invalid or expired GitHub authorization request.");
    }
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: config.githubClientId, client_secret: config.githubClientSecret, code, redirect_uri: config.githubCallbackUrl }),
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) return res.status(502).send("GitHub did not issue an access token.");
    const userResponse = await fetch("https://api.github.com/user", {
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token.access_token}`, "X-GitHub-Api-Version": "2022-11-28" },
    });
    const user = await userResponse.json();
    if (!userResponse.ok || !user.login) return res.status(502).send("GitHub user lookup failed.");
    saveGithubToken(user.login, token.access_token);
    getDatabase().prepare("INSERT INTO users(github_login,display_name,avatar_url,created_at) VALUES(?,?,?,?) ON CONFLICT(github_login) DO UPDATE SET display_name=excluded.display_name,avatar_url=excluded.avatar_url").run(user.login, user.name || user.login, user.avatar_url || null, new Date().toISOString());
    const payload = base64url(JSON.stringify({ login: user.login, name: user.name || user.login, issuedAt: Date.now() }));
    res.cookie("runxr_session", `${payload}.${sign(payload)}`, { httpOnly: true, sameSite: "lax", secure: req.secure, maxAge: 8 * 60 * 60 * 1000 });
    recordAudit({ actorLogin: user.login, action: "auth.signed_in", resourceType: "session", resourceId: user.login, ip: req.ip });
    return res.redirect("/dashboard");
  } catch (error) {
    return next(error);
  }
});

router.get("/me", (req, res) => res.json(readSession(req) || {}));
router.post("/logout", (req, res) => {
  const session = readSession(req);
  res.clearCookie("runxr_session", { httpOnly: true, sameSite: "lax", secure: req.secure });
  if (session?.login) recordAudit({ actorLogin: session.login, action: "auth.signed_out", resourceType: "session", resourceId: session.login, ip: req.ip });
  return res.sendStatus(204);
});

export default router;
