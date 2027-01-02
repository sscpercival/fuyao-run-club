import type Database from "better-sqlite3";
import { z } from "zod";
import { ActivityError, type ActivityStatus } from "./index.js";

const isoDateTimeSchema = z.iso.datetime({ offset: true });

export const adminActivityStatusSchema = z.enum(["draft", "open", "ongoing", "finished", "cancelled"]);

const adminActivityBaseSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(5000).default(""),
  startAt: isoDateTimeSchema,
  endAt: isoDateTimeSchema,
  location: z.string().trim().min(1).max(200),
  routeNote: z.string().trim().max(2000).default(""),
  distanceKm: z.number().finite().positive().nullable().optional(),
  paceGroups: z.array(z.string().trim().min(1).max(50)).max(20).refine((groups) => new Set(groups).size === groups.length, "配速组不能重复").default([]),
  capacity: z.number().int().positive().max(10000),
  status: adminActivityStatusSchema.default("open"),
});

export const adminActivitySchema = adminActivityBaseSchema.refine((value) => Date.parse(value.endAt) >= Date.parse(value.startAt), {
  message: "结束时间不能早于开始时间",
  path: ["endAt"],
});

export const adminActivityPatchSchema = adminActivityBaseSchema.partial().refine((value) => Object.values(value).some((item) => item !== undefined), {
  message: "至少提供一个需要更新的字段",
});

export const adminActivityListQuerySchema = z.object({
  status: adminActivityStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const registrationExportQuerySchema = z.object({
  format: z.enum(["json", "csv"]).default("json"),
});

export interface AdminActivity {
  id: number;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  location: string;
  routeNote: string;
  distanceKm: number | null;
  paceGroups: string[];
  capacity: number;
  status: ActivityStatus;
  registeredCount: number;
  remainingSpots: number;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface RegistrationRow {
  id: number;
  studentId: string;
  name: string;
  paceGroup: string | null;
  status: "registered";
  createdAt: string;
}

interface AdminActivityRow {
  id: number;
  title: string;
  description: string;
  start_at: string;
  end_at: string;
  location: string;
  route_note: string;
  distance_km: number | null;
  pace_groups: string;
  capacity: number;
  status: ActivityStatus;
  created_by: number | null;
  created_at: string;
  updated_at: string;
  registered_count: number;
}

const selectActivity = `
  SELECT a.*,
    (SELECT COUNT(*) FROM registrations r WHERE r.activity_id = a.id AND r.status = 'registered') AS registered_count
  FROM activities a
`;

function normalizeTimestamp(value: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return `${value.replace(" ", "T")}.000Z`;
  return value;
}

function mapAdminActivity(row: AdminActivityRow): AdminActivity {
  let paceGroups: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.pace_groups);
    if (Array.isArray(parsed)) paceGroups = parsed.filter((item): item is string => typeof item === "string");
  } catch {
    paceGroups = [];
  }
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startAt: normalizeTimestamp(row.start_at),
    endAt: normalizeTimestamp(row.end_at),
    location: row.location,
    routeNote: row.route_note,
    distanceKm: row.distance_km,
    paceGroups,
    capacity: row.capacity,
    status: row.status,
    registeredCount: row.registered_count,
    remainingSpots: Math.max(0, row.capacity - row.registered_count),
    createdBy: row.created_by,
    createdAt: normalizeTimestamp(row.created_at),
    updatedAt: normalizeTimestamp(row.updated_at),
  };
}

function findRow(db: Database.Database, id: number): AdminActivityRow | undefined {
  return db.prepare(`${selectActivity} WHERE a.id = ?`).get(id) as AdminActivityRow | undefined;
}

function requireRow(db: Database.Database, id: number): AdminActivityRow {
  const row = findRow(db, id);
  if (!row) throw new ActivityError(404, "NOT_FOUND", "活动不存在");
  return row;
}

function audit(db: Database.Database, adminId: number, action: string, targetId: number, detail: Record<string, unknown>): void {
  db.prepare("INSERT INTO audit_logs (admin_id, action, target_type, target_id, detail_json) VALUES (?, ?, 'activity', ?, ?)")
    .run(adminId, action, String(targetId), JSON.stringify(detail));
}

export function listAdminActivities(
  db: Database.Database,
  options: { status?: ActivityStatus; page: number; pageSize: number },
): { items: AdminActivity[]; total: number; page: number; pageSize: number } {
  const where = options.status ? "WHERE a.status = ?" : "";
  const params = options.status ? [options.status] : [];
  const total = (db.prepare(`SELECT COUNT(*) AS count FROM activities a ${where}`).get(...params) as { count: number }).count;
  const rows = db
    .prepare(`${selectActivity} ${where} ORDER BY a.start_at DESC, a.id DESC LIMIT ? OFFSET ?`)
    .all(...params, options.pageSize, (options.page - 1) * options.pageSize) as AdminActivityRow[];
  return { items: rows.map(mapAdminActivity), total, page: options.page, pageSize: options.pageSize };
}

export function getAdminActivity(db: Database.Database, id: number): AdminActivity {
  return mapAdminActivity(requireRow(db, id));
}

export function createAdminActivity(
  db: Database.Database,
  input: z.infer<typeof adminActivitySchema>,
  adminId: number,
): AdminActivity {
  const create = db.transaction(() => {
    const now = new Date().toISOString();
    const result = db.prepare(
      `INSERT INTO activities
        (title, description, start_at, end_at, location, route_note, distance_km, pace_groups, capacity, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.title,
      input.description,
      new Date(input.startAt).toISOString(),
      new Date(input.endAt).toISOString(),
      input.location,
      input.routeNote,
      input.distanceKm ?? null,
      JSON.stringify(input.paceGroups),
      input.capacity,
      input.status,
      adminId,
      now,
      now,
    );
    const id = Number(result.lastInsertRowid);
    audit(db, adminId, "activity.create", id, { title: input.title, status: input.status });
    return mapAdminActivity(requireRow(db, id));
  });
  return create.immediate();
}

export function updateAdminActivity(
  db: Database.Database,
  id: number,
  patch: z.infer<typeof adminActivityPatchSchema>,
  adminId: number,
): AdminActivity {
  const update = db.transaction(() => {
    const current = mapAdminActivity(requireRow(db, id));
    const merged = adminActivitySchema.parse({
      title: current.title,
      description: current.description,
      startAt: current.startAt,
      endAt: current.endAt,
      location: current.location,
      routeNote: current.routeNote,
      distanceKm: current.distanceKm,
      paceGroups: current.paceGroups,
      capacity: current.capacity,
      status: current.status,
      ...patch,
    });
    const fields: string[] = [];
    const values: (string | number | null)[] = [];
    const mapping: [keyof typeof merged, string, (value: never) => string | number | null][] = [
      ["title", "title", (value) => value as string],
      ["description", "description", (value) => value as string],
      ["startAt", "start_at", (value) => new Date(value as string).toISOString()],
      ["endAt", "end_at", (value) => new Date(value as string).toISOString()],
      ["location", "location", (value) => value as string],
      ["routeNote", "route_note", (value) => value as string],
      ["distanceKm", "distance_km", (value) => value as number | null],
      ["paceGroups", "pace_groups", (value) => JSON.stringify(value as string[])],
      ["capacity", "capacity", (value) => value as number],
      ["status", "status", (value) => value as string],
    ];
    for (const [key, column, convert] of mapping) {
      if (merged[key] !== undefined) {
        fields.push(`${column} = ?`);
        values.push(convert(merged[key] as never));
      }
    }
    fields.push("updated_at = ?");
    values.push(new Date().toISOString(), id);
    db.prepare(`UPDATE activities SET ${fields.join(", ")} WHERE id = ?`).run(...values);
    audit(db, adminId, "activity.update", id, patch);
    return mapAdminActivity(requireRow(db, id));
  });
  return update.immediate();
}

export function cancelAdminActivity(db: Database.Database, id: number, adminId: number): AdminActivity {
  const cancel = db.transaction(() => {
    requireRow(db, id);
    db.prepare("UPDATE activities SET status = 'cancelled', updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
    audit(db, adminId, "activity.cancel", id, { status: "cancelled" });
    return mapAdminActivity(requireRow(db, id));
  });
  return cancel.immediate();
}

export function listAdminRegistrations(db: Database.Database, activityId: number): RegistrationRow[] {
  requireRow(db, activityId);
  return db.prepare(
    `SELECT id, student_id AS studentId, name_snapshot AS name, pace_group AS paceGroup, status, created_at AS createdAt
     FROM registrations WHERE activity_id = ? AND status = 'registered' ORDER BY created_at ASC, id ASC`,
  ).all(activityId) as RegistrationRow[];
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function registrationsCsv(rows: RegistrationRow[]): string {
  const header = ["姓名", "学号", "配速组", "报名时间"].map(csvCell).join(",");
  const lines = rows.map((row) => [row.name, row.studentId, row.paceGroup ?? "", row.createdAt].map(csvCell).join(","));
  return `\uFEFF${[header, ...lines].join("\r\n")}\r\n`;
}
