import crypto from "node:crypto";
import { config } from "./config.js";

function signature(value) { return crypto.createHmac("sha256", config.sessionSecret).update(value).digest("base64url"); }
function cookies(header = "") { return Object.fromEntries(header.split(";").map((item) => item.trim().split(/=(.*)/s)).filter(([key]) => key)); }

export function readSession(req) {
  const token = cookies(req.headers.cookie).runxr_session;
  if (!token || !config.sessionSecret) return null;
  const [payload, provided] = token.split(".");
  if (!payload || !provided) return null;
  const expected = Buffer.from(signature(payload));
  const actual = Buffer.from(provided);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!session?.login || !Number.isFinite(session.issuedAt) || Date.now() - session.issuedAt > 8 * 60 * 60 * 1000) return null;
    return session;
  } catch { return null; }
}

export function requireUser(req, res, next) {
  const user = readSession(req);
  if (!user?.login) return res.status(401).json({ error: "Sign in with GitHub first" });
  req.user = user;
  return next();
}
