import test from "node:test";
import assert from "node:assert/strict";
import { getDatabase } from "../api/services/database.js";

test("migrates the persistent production tables and job ownership fields", () => {
  const db = getDatabase();
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name));
  for (const table of ["jobs", "logs", "audit_events", "team_repositories"]) assert.ok(tables.has(table));
  const jobColumns = new Set(db.prepare("PRAGMA table_info(jobs)").all().map((column) => column.name));
  for (const column of ["repository_full_name", "triggered_by_login", "retry_of"]) assert.ok(jobColumns.has(column));
});
