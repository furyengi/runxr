import express from "express";
import { getDatabase } from "../services/database.js";
import { requireUser } from "../services/session.js";

const router = express.Router();
router.use(requireUser);

const validLogin = (value) => typeof value === "string" && /^[A-Za-z0-9-]{1,39}$/.test(value.trim());

function membership(teamId, login) {
  return getDatabase().prepare(
    "SELECT t.id, t.name, t.owner_login AS ownerLogin, m.role FROM teams t JOIN team_memberships m ON m.team_id=t.id WHERE t.id=? AND m.github_login=?",
  ).get(teamId, login);
}

function requireMembership(req, res, next) {
  const team = membership(req.params.id, req.user.login);
  if (!team) return res.status(404).json({ error: "Team not found" });
  req.team = team;
  return next();
}

function requireOwner(req, res, next) {
  if (req.team.role !== "owner") return res.status(403).json({ error: "Only team owners can manage this team" });
  return next();
}

router.get("/", (req, res) => {
  const teams = getDatabase().prepare(
    "SELECT t.id, t.name, t.owner_login AS ownerLogin, t.created_at AS createdAt, m.role, COUNT(DISTINCT members.github_login) AS memberCount, COUNT(DISTINCT repos.repository_full_name) AS repositoryCount FROM teams t JOIN team_memberships m ON m.team_id=t.id LEFT JOIN team_memberships members ON members.team_id=t.id LEFT JOIN team_repositories repos ON repos.team_id=t.id WHERE m.github_login=? GROUP BY t.id ORDER BY t.name",
  ).all(req.user.login);
  return res.json(teams.map((team) => ({ ...team, memberCount: Number(team.memberCount), repositoryCount: Number(team.repositoryCount) })));
});

router.post("/", (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (!/^[a-zA-Z0-9 _-]{2,80}$/.test(name)) return res.status(400).json({ error: "Team name must be 2-80 characters" });
  const db = getDatabase();
  const now = new Date().toISOString();
  try {
    const result = db.prepare("INSERT INTO teams(name,owner_login,created_at) VALUES(?,?,?)").run(name, req.user.login, now);
    db.prepare("INSERT INTO team_memberships(team_id,github_login,role) VALUES(?,?, 'owner')").run(result.lastInsertRowid, req.user.login);
    return res.status(201).json({ id: Number(result.lastInsertRowid), name, role: "owner", memberCount: 1, repositoryCount: 0 });
  } catch {
    return res.status(409).json({ error: "Team name already exists" });
  }
});

router.get("/:id/members", requireMembership, (req, res) => {
  const members = getDatabase().prepare("SELECT github_login AS githubLogin, role FROM team_memberships WHERE team_id=? ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, github_login").all(req.team.id);
  return res.json({ team: req.team, members });
});

router.post("/:id/members", requireMembership, requireOwner, (req, res) => {
  const login = typeof req.body.githubLogin === "string" ? req.body.githubLogin.trim() : "";
  if (!validLogin(login)) return res.status(400).json({ error: "Invalid GitHub login" });
  const result = getDatabase().prepare("INSERT OR IGNORE INTO team_memberships(team_id,github_login,role) VALUES(?,?,'member')").run(req.team.id, login);
  return res.status(result.changes ? 201 : 200).json({ teamId: req.team.id, githubLogin: login, role: "member", added: Boolean(result.changes) });
});

router.delete("/:id/members/:login", requireMembership, requireOwner, (req, res) => {
  const login = req.params.login;
  if (!validLogin(login)) return res.status(400).json({ error: "Invalid GitHub login" });
  if (login.toLowerCase() === req.user.login.toLowerCase()) return res.status(400).json({ error: "Transfer ownership before removing yourself" });
  const result = getDatabase().prepare("DELETE FROM team_memberships WHERE team_id=? AND github_login=? AND role='member'").run(req.team.id, login);
  return result.changes ? res.sendStatus(204) : res.status(404).json({ error: "Member not found" });
});

router.get("/:id/repositories", requireMembership, (req, res) => {
  const repositories = getDatabase().prepare("SELECT repository_full_name AS fullName, added_by_login AS addedByLogin, added_at AS addedAt FROM team_repositories WHERE team_id=? ORDER BY repository_full_name").all(req.team.id);
  return res.json({ team: req.team, repositories });
});

router.post("/:id/repositories", requireMembership, requireOwner, (req, res) => {
  const fullName = typeof req.body.fullName === "string" ? req.body.fullName.trim() : "";
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) return res.status(400).json({ error: "Invalid repository name" });
  const connected = getDatabase().prepare("SELECT 1 FROM connected_repositories WHERE github_login=? AND full_name=?").get(req.user.login, fullName);
  if (!connected) return res.status(409).json({ error: "Connect this repository before sharing it with a team" });
  const result = getDatabase().prepare("INSERT OR IGNORE INTO team_repositories(team_id,repository_full_name,added_by_login,added_at) VALUES(?,?,?,?)").run(req.team.id, fullName, req.user.login, new Date().toISOString());
  return res.status(result.changes ? 201 : 200).json({ teamId: req.team.id, fullName, shared: Boolean(result.changes) });
});

router.delete("/:id/repositories/:owner/:repository", requireMembership, requireOwner, (req, res) => {
  const fullName = `${req.params.owner}/${req.params.repository}`;
  const result = getDatabase().prepare("DELETE FROM team_repositories WHERE team_id=? AND repository_full_name=?").run(req.team.id, fullName);
  return result.changes ? res.sendStatus(204) : res.status(404).json({ error: "Shared repository not found" });
});

export default router;
