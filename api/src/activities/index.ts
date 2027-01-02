import type Database from "better-sqlite3";
import { z } from "zod";

const publicActivityStatusSchema = z.enum(["open", "ongoing", "finished"]);
const activityStatusSchema = z.enum(["draft", "open", "ongoing", "finished", "cancelled"]);

export const activityIdParamSchema = z.object({
  id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const activityListQuerySchema = z.object({
  status: publicActivityStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const registrationSchema = z.object({
  studentId: z.string().trim().min(4).max(20),
  name: z.string().trim().min(1).max(30),
  paceGroup: z.string().trim().min(1).max(50).nullable().optional(),
});

export const cancellationSchema = z.object({
  studentId: z.string().trim().min(4).max(20),
});

export type PublicActivityStatus = z.infer<typeof publicActivityStatusSchema>;
export type ActivityStatus = z.infer<typeof activityStatusSchema>;

export interface Activity {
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
  status: PublicActivityStatus;
  registeredCount: number;
  remainingSpots: number;
  createdAt: string;
  updatedAt: string;
}

export interface RegistrationResult {
  activityId: number;
  studentId: string;
  name: string;
  paceGroup: string | null;
  status: "registered" | "cancelled";
  registeredCount: number;
  remainingSpots: number;
}

export class ActivityError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface ActivityRow {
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
  created_at: string;
  updated_at: string;
  registered_count: number;
}

function normalizeTimestamp(value: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return `${value.replace(" ", "T")}.000Z`;
  }
  return value;
}

function parsePaceGroups(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function effectiveActivityStatus(row: Pick<ActivityRow, "status" | "start_at" | "end_at">, now = new Date()): ActivityStatus {
  if (row.status === "cancelled" || row.status === "draft") return row.status;
  const endAt = Date.parse(row.end_at);
  const startAt = Date.parse(row.start_at);
  if (Number.isFinite(endAt) && now.getTime() >= endAt) return "finished";
  if (row.status === "finished") return "finished";
  if (Number.isFinite(startAt) && now.getTime() >= startAt) return "ongoing";
  return "open";
}

function mapActivity(row: ActivityRow, now = new Date()): Activity {
  const status = effectiveActivityStatus(row, now);
  if (status === "draft" || status === "cancelled") {
    throw new ActivityError(404, "NOT_FOUND", "活动不存在");
  }
  const registeredCount = row.registered_count;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startAt: normalizeTimestamp(row.start_at),
    endAt: normalizeTimestamp(row.end_at),
    location: row.location,
    routeNote: row.route_note,
    distanceKm: row.distance_km,
    paceGroups: parsePaceGroups(row.pace_groups),
    capacity: row.capacity,
    status,
    registeredCount,
    remainingSpots: Math.max(0, row.capacity - registeredCount),
    createdAt: normalizeTimestamp(row.created_at),
    updatedAt: normalizeTimestamp(row.updated_at),
  };
}

const activitySelect = `
  SELECT a.*,
    (SELECT COUNT(*) FROM registrations r WHERE r.activity_id = a.id AND r.status = 'registered') AS registered_count
  FROM activities a
`;

function findActivityRow(db: Database.Database, id: number): ActivityRow | undefined {
  return db.prepare(`${activitySelect} WHERE a.id = ?`).get(id) as ActivityRow | undefined;
}

function publicActivity(db: Database.Database, id: number, now = new Date()): Activity {
  const row = findActivityRow(db, id);
  if (!row || row.status === "draft" || row.status === "cancelled") {
    throw new ActivityError(404, "NOT_FOUND", "活动不存在");
  }
  return mapActivity(row, now);
}

export function listActivities(
  db: Database.Database,
  options: { status?: PublicActivityStatus; page: number; pageSize: number },
  now = new Date(),
): { items: Activity[]; total: number; page: number; pageSize: number } {
  const rows = db
    .prepare(`${activitySelect} WHERE a.status NOT IN ('draft', 'cancelled') ORDER BY a.start_at ASC, a.id DESC`)
    .all() as ActivityRow[];
  const activities = rows.map((row) => mapActivity(row, now));
  const filtered = options.status ? activities.filter((activity) => activity.status === options.status) : activities;
  const statusRank: Record<PublicActivityStatus, number> = { open: 0, ongoing: 1, finished: 2 };
  filtered.sort((first, second) => {
    const rankDifference = statusRank[first.status] - statusRank[second.status];
    if (rankDifference !== 0) return rankDifference;
    if (first.status === "finished") return Date.parse(second.startAt) - Date.parse(first.startAt);
    return Date.parse(first.startAt) - Date.parse(second.startAt);
  });
  const offset = (options.page - 1) * options.pageSize;
  return {
    items: filtered.slice(offset, offset + options.pageSize),
    total: filtered.length,
    page: options.page,
    pageSize: options.pageSize,
  };
}

export function getActivity(db: Database.Database, id: number, now = new Date()): Activity {
  return publicActivity(db, id, now);
}

export function registerForActivity(
  db: Database.Database,
  activityId: number,
  input: { studentId: string; name: string; paceGroup?: string | null },
  now = new Date(),
): RegistrationResult {
  const register = db.transaction(() => {
    const row = findActivityRow(db, activityId);
    if (!row || row.status === "draft" || row.status === "cancelled") {
      throw new ActivityError(404, "NOT_FOUND", "活动不存在");
    }
    const activity = mapActivity(row, now);
    if (activity.status !== "open") {
      throw new ActivityError(400, "VALIDATION_ERROR", "活动当前不在报名阶段");
    }
    if (activity.paceGroups.length > 0 && input.paceGroup && !activity.paceGroups.includes(input.paceGroup)) {
      throw new ActivityError(400, "VALIDATION_ERROR", "配速组不属于此活动");
    }

    const member = db.prepare("SELECT student_id, name FROM members WHERE student_id = ?").get(input.studentId) as
      | { student_id: string; name: string }
      | undefined;
    if (member && member.name !== input.name) {
      throw new ActivityError(400, "VALIDATION_ERROR", "姓名与学号档案不一致，请联系负责人核对档案");
    }

    const existing = db
      .prepare("SELECT id, status FROM registrations WHERE activity_id = ? AND student_id = ?")
      .get(activityId, input.studentId) as { id: number; status: "registered" | "cancelled" } | undefined;
    if (existing?.status === "registered") {
      throw new ActivityError(409, "DUPLICATE_REGISTRATION", "该学号已报名此活动");
    }
    if (activity.registeredCount >= activity.capacity) {
      throw new ActivityError(409, "ACTIVITY_FULL", "活动名额已满");
    }

    db.prepare("INSERT INTO members (student_id, name) VALUES (?, ?) ON CONFLICT(student_id) DO NOTHING").run(input.studentId, input.name);
    const paceGroup = input.paceGroup ?? null;
    if (existing) {
      db.prepare(
        "UPDATE registrations SET name_snapshot = ?, pace_group = ?, status = 'registered', created_at = ?, cancelled_at = NULL WHERE id = ?",
      ).run(input.name, paceGroup, now.toISOString(), existing.id);
    } else {
      db.prepare(
        "INSERT INTO registrations (activity_id, student_id, name_snapshot, pace_group, status) VALUES (?, ?, ?, ?, 'registered')",
      ).run(activityId, input.studentId, input.name, paceGroup);
    }

    const updated = mapActivity(findActivityRow(db, activityId)!, now);
    return {
      activityId,
      studentId: input.studentId,
      name: input.name,
      paceGroup,
      status: "registered" as const,
      registeredCount: updated.registeredCount,
      remainingSpots: updated.remainingSpots,
    };
  });

  return register.immediate();
}

export function cancelRegistration(
  db: Database.Database,
  activityId: number,
  studentId: string,
  now = new Date(),
): RegistrationResult {
  const cancel = db.transaction(() => {
    const row = findActivityRow(db, activityId);
    if (!row || row.status === "draft" || row.status === "cancelled") {
      throw new ActivityError(404, "NOT_FOUND", "活动不存在");
    }
    const existing = db
      .prepare("SELECT id, name_snapshot, pace_group FROM registrations WHERE activity_id = ? AND student_id = ? AND status = 'registered'")
      .get(activityId, studentId) as { id: number; name_snapshot: string; pace_group: string | null } | undefined;
    if (!existing) {
      throw new ActivityError(404, "NOT_FOUND", "未找到该学号的有效报名记录");
    }
    db.prepare("UPDATE registrations SET status = 'cancelled', cancelled_at = ? WHERE id = ?").run(now.toISOString(), existing.id);
    const updated = mapActivity(findActivityRow(db, activityId)!, now);
    return {
      activityId,
      studentId,
      name: existing.name_snapshot,
      paceGroup: existing.pace_group,
      status: "cancelled" as const,
      registeredCount: updated.registeredCount,
      remainingSpots: updated.remainingSpots,
    };
  });

  return cancel.immediate();
}
