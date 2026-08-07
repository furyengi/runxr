import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.js";

let database;

export function getDatabase() {
  if (database) return database;
  fs.mkdirSync(path.dirname(config.databaseFile), { recursive: true });
  database = new DatabaseSync(config.databaseFile);
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repo TEXT NOT NULL, branch TEXT NOT NULL, commit_sha TEXT,
      status TEXT NOT NULL CHECK(status IN ('queued','running','done','failed')),
      created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT, owner_login TEXT
    );
    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL,
      timestamp TEXT NOT NULL, line TEXT NOT NULL,
      FOREIGN KEY(job_id) REFERENCES jobs(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT, github_login TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL, avatar_url TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, owner_login TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS team_memberships (
      team_id INTEGER NOT NULL, github_login TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member',
      PRIMARY KEY(team_id, github_login), FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS team_repositories (
      team_id INTEGER NOT NULL, repository_full_name TEXT NOT NULL,
      added_by_login TEXT NOT NULL, added_at TEXT NOT NULL,
      PRIMARY KEY(team_id, repository_full_name),
      FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS github_tokens (
      github_login TEXT PRIMARY KEY, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, tag TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS connected_repositories (
      id INTEGER PRIMARY KEY AUTOINCREMENT, github_login TEXT NOT NULL, full_name TEXT NOT NULL,
      private INTEGER NOT NULL, default_branch TEXT NOT NULL, html_url TEXT NOT NULL,
      connected_at TEXT NOT NULL, UNIQUE(github_login, full_name)
    );
    CREATE TABLE IF NOT EXISTS audit_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, actor_login TEXT, action TEXT NOT NULL,
      resource_type TEXT NOT NULL, resource_id TEXT, details TEXT, ip_address TEXT,
      created_at TEXT NOT NULL
    );
  `);
  const jobColumns = database.prepare("PRAGMA table_info(jobs)").all().map((column) => column.name);
  for (const [column, definition] of [["repository_full_name", "TEXT"], ["triggered_by_login", "TEXT"], ["retry_of", "INTEGER"]]) {
    if (!jobColumns.includes(column)) database.exec(`ALTER TABLE jobs ADD COLUMN ${column} ${definition}`);
  }
  database.exec("CREATE INDEX IF NOT EXISTS jobs_repository_full_name_idx ON jobs(repository_full_name); CREATE INDEX IF NOT EXISTS logs_job_id_idx ON logs(job_id); CREATE INDEX IF NOT EXISTS audit_events_actor_idx ON audit_events(actor_login, id DESC);");
  return database;
}
