import crypto from "node:crypto";
import { config } from "./config.js";
import { getDatabase } from "./database.js";

function key() { return crypto.createHash("sha256").update(config.tokenEncryptionKey || config.sessionSecret).digest(); }
export function saveGithubToken(login, token) { const iv=crypto.randomBytes(12), cipher=crypto.createCipheriv("aes-256-gcm",key(),iv); const ciphertext=Buffer.concat([cipher.update(token,"utf8"),cipher.final()]); getDatabase().prepare("INSERT INTO github_tokens(github_login,ciphertext,iv,tag,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(github_login) DO UPDATE SET ciphertext=excluded.ciphertext,iv=excluded.iv,tag=excluded.tag,updated_at=excluded.updated_at").run(login,ciphertext.toString("base64"),iv.toString("base64"),cipher.getAuthTag().toString("base64"),new Date().toISOString()); }
export function getGithubToken(login) { const row=getDatabase().prepare("SELECT * FROM github_tokens WHERE github_login=?").get(login); if(!row) return null; const decipher=crypto.createDecipheriv("aes-256-gcm",key(),Buffer.from(row.iv,"base64")); decipher.setAuthTag(Buffer.from(row.tag,"base64")); return Buffer.concat([decipher.update(Buffer.from(row.ciphertext,"base64")),decipher.final()]).toString("utf8"); }
