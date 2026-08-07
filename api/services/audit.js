import { getDatabase } from "./database.js";

export function recordAudit({ actorLogin = null, action, resourceType, resourceId = null, details = null, ip = null }) {
  getDatabase().prepare("INSERT INTO audit_events(actor_login,action,resource_type,resource_id,details,ip_address,created_at) VALUES(?,?,?,?,?,?,?)").run(
    actorLogin, action, resourceType, resourceId, details ? JSON.stringify(details).slice(0, 4000) : null, ip, new Date().toISOString(),
  );
}

export function listAudit(login, limit = 100) {
  return getDatabase().prepare("SELECT actor_login AS actorLogin, action, resource_type AS resourceType, resource_id AS resourceId, details, ip_address AS ipAddress, created_at AS createdAt FROM audit_events WHERE actor_login=? ORDER BY id DESC LIMIT ?").all(login, limit).map((event) => ({ ...event, details: event.details ? JSON.parse(event.details) : null }));
}
