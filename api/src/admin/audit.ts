import type Database from "better-sqlite3";
import { z } from "zod";

export const auditLogQuerySchema = z.object({
  action: z.string().trim().max(60).optional(),
  targetType: z.string().trim().max(30).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export interface AuditEntry {
  adminId: number | null;
  action: string;
  targetType: string;
  targetId: string;
  detail: Record<string, unknown>;
}

export interface AuditLogItem {
  id: number;
  adminId: number | null;
  adminUsername: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  detail: Record<string, unknown>;
  createdAt: string;
}

function normalizeTimestamp(value: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return `${value.replace(" ", "T")}.000Z`;
  }
  return value;
}

function parseDetail(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** 写入审计日志：管理员的所有写操作都必须调用。 */
export function writeAudit(db: Database.Database, entry: AuditEntry, now = new Date()): void {
  db.prepare(
    "INSERT INTO audit_logs (admin_id, action, target_type, target_id, detail_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(entry.adminId, entry.action, entry.targetType, entry.targetId, JSON.stringify(entry.detail), now.toISOString());
}

interface AuditRow {
  id: number;
  admin_id: number | null;
  admin_username: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  detail_json: string;
  created_at: string;
}

export function listAuditLogs(
  db: Database.Database,
  options: { action?: string; targetType?: string; page: number; pageSize: number },
): { items: AuditLogItem[]; total: number; page: number; pageSize: number } {
  const conditions: string[] = [];
  const params: string[] = [];
  if (options.action) {
    conditions.push("l.action = ?");
    params.push(options.action);
  }
  if (options.targetType) {
    conditions.push("l.target_type = ?");
    params.push(options.targetType);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const total = (db.prepare(`SELECT COUNT(*) AS count FROM audit_logs l ${where}`).get(...params) as { count: number }).count;
  const rows = db
    .prepare(
      `SELECT l.id, l.admin_id, a.username AS admin_username, l.action, l.target_type, l.target_id, l.detail_json, l.created_at
       FROM audit_logs l
       LEFT JOIN admins a ON a.id = l.admin_id
       ${where}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, options.pageSize, (options.page - 1) * options.pageSize) as AuditRow[];
  return {
    items: rows.map((row) => ({
      id: row.id,
      adminId: row.admin_id,
      adminUsername: row.admin_username,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      detail: parseDetail(row.detail_json),
      createdAt: normalizeTimestamp(row.created_at),
    })),
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}
