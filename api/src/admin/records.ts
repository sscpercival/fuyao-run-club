import type Database from "better-sqlite3";
import { z } from "zod";
import { isValidDateString } from "../time/index.js";
import { writeAudit } from "./audit.js";
import { AdminError } from "./errors.js";
import { toCsv } from "./csv.js";

export const adminCheckinQuerySchema = z.object({
  date: z.string().refine(isValidDateString, "日期格式应为 YYYY-MM-DD").optional(),
  activityId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  format: z.enum(["json", "csv"]).default("json"),
});

export const adminRunQuerySchema = z.object({
  verifyState: z.enum(["unverified", "verified", "flagged"]).optional(),
  status: z.enum(["published", "removed"]).optional(),
  anomaly: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  format: z.enum(["json", "csv"]).default("json"),
});

export const runVerifySchema = z.object({
  action: z.enum(["verify", "flag"]),
  note: z.string().trim().max(500).optional(),
});

export const runStatusSchema = z.object({
  status: z.enum(["removed", "published"]),
  note: z.string().trim().max(500).optional(),
});

export const adminMemberQuerySchema = z.object({
  q: z.string().trim().max(50).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminPostQuerySchema = z.object({
  tag: z.enum(["gear", "training", "race", "newbie"]).optional(),
  status: z.enum(["published", "removed"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminRecordIdParamSchema = z.object({
  id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export type RunVerifyState = "unverified" | "verified" | "flagged";
export type RunStatus = "published" | "removed";

export type RunAnomalyFlag =
  | "pace_too_fast"
  | "pace_too_slow"
  | "duration_distance_mismatch"
  | "distance_too_long"
  | "duplicate_photo_url";

/** 合理跑步配速下限：2 分 30 秒/公里；低于此值视为配速过快。 */
export const PACE_FAST_LIMIT_SEC_PER_KM = 150;
/** 合理跑步配速上限：10 分 00 秒/公里；高于此值视为配速过慢。 */
export const PACE_SLOW_LIMIT_SEC_PER_KM = 600;
/** 单次跑步距离上限：60 公里；超过视为距离与时间明显不匹配。 */
export const MAX_SINGLE_RUN_KM = 60;

/** 仅作异常提示、不拦截提交，由管理员事后核验判断。 */
export function detectRunAnomalies(
  run: { distanceKm: number; durationSec: number; photoUrl: string },
  duplicatePhotoUrls: ReadonlySet<string> = new Set(),
): RunAnomalyFlag[] {
  const flags: RunAnomalyFlag[] = [];
  const paceSecPerKm = run.durationSec / run.distanceKm;
  if (paceSecPerKm < PACE_FAST_LIMIT_SEC_PER_KM) flags.push("pace_too_fast");
  if (paceSecPerKm > PACE_SLOW_LIMIT_SEC_PER_KM) flags.push("pace_too_slow");
  if (run.durationSec < run.distanceKm * 60) flags.push("duration_distance_mismatch");
  if (run.distanceKm > MAX_SINGLE_RUN_KM) flags.push("distance_too_long");
  if (duplicatePhotoUrls.has(run.photoUrl)) flags.push("duplicate_photo_url");
  return flags;
}

function normalizeTimestamp(value: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return `${value.replace(" ", "T")}.000Z`;
  }
  return value;
}

// ---------------------------------------------------------------------------
// 拍照打卡记录
// ---------------------------------------------------------------------------

export interface AdminCheckinItem {
  id: number;
  studentId: string;
  name: string;
  activityId: number | null;
  activityTitle: string | null;
  photoUrl: string;
  note: string;
  checkinDate: string;
  createdAt: string;
}

interface AdminCheckinRow {
  id: number;
  student_id: string;
  name: string;
  activity_id: number | null;
  activity_title: string | null;
  photo_url: string;
  note: string;
  checkin_date: string;
  created_at: string;
}

function queryAdminCheckins(db: Database.Database, filters: { date?: string; activityId?: number }): AdminCheckinItem[] {
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  if (filters.date) {
    conditions.push("c.checkin_date = ?");
    params.push(filters.date);
  }
  if (filters.activityId !== undefined) {
    conditions.push("c.activity_id = ?");
    params.push(filters.activityId);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT c.id, c.student_id, m.name, c.activity_id, a.title AS activity_title, c.photo_url, c.note, c.checkin_date, c.created_at
       FROM checkins c
       JOIN members m ON m.student_id = c.student_id
       LEFT JOIN activities a ON a.id = c.activity_id
       ${where}
       ORDER BY c.checkin_date DESC, c.id DESC`,
    )
    .all(...params) as AdminCheckinRow[];
  return rows.map((row) => ({
    id: row.id,
    studentId: row.student_id,
    name: row.name,
    activityId: row.activity_id,
    activityTitle: row.activity_title,
    photoUrl: row.photo_url,
    note: row.note,
    checkinDate: row.checkin_date,
    createdAt: normalizeTimestamp(row.created_at),
  }));
}

export function listAdminCheckins(
  db: Database.Database,
  options: { date?: string; activityId?: number; page: number; pageSize: number },
): { items: AdminCheckinItem[]; total: number; page: number; pageSize: number } {
  const all = queryAdminCheckins(db, options);
  const offset = (options.page - 1) * options.pageSize;
  return { items: all.slice(offset, offset + options.pageSize), total: all.length, page: options.page, pageSize: options.pageSize };
}

export function adminCheckinsCsv(db: Database.Database, filters: { date?: string; activityId?: number }): string {
  const rows = queryAdminCheckins(db, filters);
  return toCsv(
    ["姓名", "学号", "打卡日期", "关联活动", "备注", "凭证照片", "提交时间"],
    rows.map((row) => [
      row.name,
      row.studentId,
      row.checkinDate,
      row.activityTitle ?? "",
      row.note,
      row.photoUrl,
      row.createdAt,
    ]),
  );
}

// ---------------------------------------------------------------------------
// 里程记录（含异常提示、核验、下线）
// ---------------------------------------------------------------------------

export interface AdminRunItem {
  id: number;
  studentId: string;
  name: string;
  activityId: number | null;
  activityTitle: string | null;
  distanceKm: number;
  durationSec: number;
  paceSecPerKm: number;
  runDate: string;
  photoUrl: string;
  cadenceSpm: number | null;
  heartRateBpm: number | null;
  caloriesKcal: number | null;
  note: string;
  status: RunStatus;
  verifyState: RunVerifyState;
  verifyNote: string | null;
  verifiedBy: number | null;
  verifiedAt: string | null;
  createdAt: string;
  anomalyFlags: RunAnomalyFlag[];
  anomalous: boolean;
}

interface AdminRunRow {
  id: number;
  student_id: string;
  name: string;
  activity_id: number | null;
  activity_title: string | null;
  distance_km: number;
  duration_sec: number;
  run_date: string;
  photo_url: string;
  cadence_spm: number | null;
  heart_rate_bpm: number | null;
  calories_kcal: number | null;
  note: string;
  status: RunStatus;
  verify_state: RunVerifyState;
  verify_note: string | null;
  verified_by: number | null;
  verified_at: string | null;
  created_at: string;
}

const adminRunSelect = `
  SELECT r.*, m.name, a.title AS activity_title
  FROM runs r
  JOIN members m ON m.student_id = r.student_id
  LEFT JOIN activities a ON a.id = r.activity_id
`;

function duplicatePhotoUrls(db: Database.Database): Set<string> {
  const rows = db
    .prepare("SELECT photo_url FROM runs GROUP BY photo_url HAVING COUNT(*) > 1")
    .all() as { photo_url: string }[];
  return new Set(rows.map((row) => row.photo_url));
}

function mapAdminRun(row: AdminRunRow, duplicates: ReadonlySet<string> = new Set()): AdminRunItem {
  const anomalyFlags = detectRunAnomalies(
    { distanceKm: row.distance_km, durationSec: row.duration_sec, photoUrl: row.photo_url },
    duplicates,
  );
  return {
    id: row.id,
    studentId: row.student_id,
    name: row.name,
    activityId: row.activity_id,
    activityTitle: row.activity_title,
    distanceKm: row.distance_km,
    durationSec: row.duration_sec,
    paceSecPerKm: Math.round((row.duration_sec / row.distance_km) * 10) / 10,
    runDate: row.run_date,
    photoUrl: row.photo_url,
    cadenceSpm: row.cadence_spm,
    heartRateBpm: row.heart_rate_bpm,
    caloriesKcal: row.calories_kcal,
    note: row.note,
    status: row.status,
    verifyState: row.verify_state,
    verifyNote: row.verify_note,
    verifiedBy: row.verified_by,
    verifiedAt: row.verified_at === null ? null : normalizeTimestamp(row.verified_at),
    createdAt: normalizeTimestamp(row.created_at),
    anomalyFlags,
    anomalous: anomalyFlags.length > 0,
  };
}

function queryAdminRuns(
  db: Database.Database,
  filters: { verifyState?: RunVerifyState; status?: RunStatus; anomaly?: boolean },
): AdminRunItem[] {
  const conditions: string[] = [];
  const params: string[] = [];
  if (filters.verifyState) {
    conditions.push("r.verify_state = ?");
    params.push(filters.verifyState);
  }
  if (filters.status) {
    conditions.push("r.status = ?");
    params.push(filters.status);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(`${adminRunSelect} ${where} ORDER BY r.created_at DESC, r.id DESC`)
    .all(...params) as AdminRunRow[];
  const duplicates = duplicatePhotoUrls(db);
  const items = rows.map((row) => mapAdminRun(row, duplicates));
  return filters.anomaly ? items.filter((item) => item.anomalous) : items;
}

export function listAdminRuns(
  db: Database.Database,
  options: { verifyState?: RunVerifyState; status?: RunStatus; anomaly: boolean; page: number; pageSize: number },
): { items: AdminRunItem[]; total: number; page: number; pageSize: number } {
  const all = queryAdminRuns(db, options);
  const offset = (options.page - 1) * options.pageSize;
  return { items: all.slice(offset, offset + options.pageSize), total: all.length, page: options.page, pageSize: options.pageSize };
}

export function adminRunsCsv(
  db: Database.Database,
  filters: { verifyState?: RunVerifyState; status?: RunStatus; anomaly: boolean },
): string {
  const rows = queryAdminRuns(db, filters);
  return toCsv(
    ["姓名", "学号", "日期", "距离(km)", "用时(秒)", "配速(秒/公里)", "状态", "核验状态", "异常提示", "备注", "凭证照片", "提交时间"],
    rows.map((row) => [
      row.name,
      row.studentId,
      row.runDate,
      String(row.distanceKm),
      String(row.durationSec),
      String(row.paceSecPerKm),
      row.status === "published" ? "已发布" : "已下线",
      row.verifyState === "verified" ? "已核验" : row.verifyState === "flagged" ? "异常" : "待核验",
      row.anomalyFlags.join("|"),
      row.note,
      row.photoUrl,
      row.createdAt,
    ]),
  );
}

export function getAdminRun(db: Database.Database, id: number): AdminRunItem {
  const row = db.prepare(`${adminRunSelect} WHERE r.id = ?`).get(id) as AdminRunRow | undefined;
  if (!row) throw new AdminError(404, "NOT_FOUND", "里程记录不存在");
  return mapAdminRun(row, duplicatePhotoUrls(db));
}

export function verifyAdminRun(
  db: Database.Database,
  id: number,
  input: z.infer<typeof runVerifySchema>,
  adminId: number,
  now = new Date(),
): AdminRunItem {
  const run = db.transaction((): AdminRunItem => {
    const current = getAdminRun(db, id);
    const verifyState: RunVerifyState = input.action === "verify" ? "verified" : "flagged";
    const note = input.note ?? null;
    db.prepare("UPDATE runs SET verify_state = ?, verify_note = ?, verified_by = ?, verified_at = ? WHERE id = ?")
      .run(verifyState, note, adminId, now.toISOString(), id);
    writeAudit(
      db,
      {
        adminId,
        action: input.action === "verify" ? "run.verify" : "run.flag",
        targetType: "run",
        targetId: String(id),
        detail: { verifyState, previousVerifyState: current.verifyState, note },
      },
      now,
    );
    return getAdminRun(db, id);
  });
  return run.immediate();
}

export function setAdminRunStatus(
  db: Database.Database,
  id: number,
  input: z.infer<typeof runStatusSchema>,
  adminId: number,
  now = new Date(),
): AdminRunItem {
  const run = db.transaction((): AdminRunItem => {
    const current = getAdminRun(db, id);
    db.prepare("UPDATE runs SET status = ? WHERE id = ?").run(input.status, id);
    writeAudit(
      db,
      {
        adminId,
        action: input.status === "removed" ? "run.remove" : "run.restore",
        targetType: "run",
        targetId: String(id),
        detail: { status: input.status, previousStatus: current.status, note: input.note ?? null },
      },
      now,
    );
    return getAdminRun(db, id);
  });
  return run.immediate();
}

// ---------------------------------------------------------------------------
// 成员列表
// ---------------------------------------------------------------------------

export interface AdminMemberItem {
  studentId: string;
  name: string;
  totalKm: number;
  runCount: number;
  checkinCount: number;
  postCount: number;
  commentCount: number;
  createdAt: string;
}

interface AdminMemberRow {
  student_id: string;
  name: string;
  total_km: number;
  run_count: number;
  checkin_count: number;
  post_count: number;
  comment_count: number;
  created_at: string;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export function listAdminMembers(
  db: Database.Database,
  options: { q?: string; page: number; pageSize: number },
): { items: AdminMemberItem[]; total: number; page: number; pageSize: number } {
  const where = options.q ? "WHERE m.name LIKE ? ESCAPE '\\' OR m.student_id LIKE ? ESCAPE '\\'" : "";
  const pattern = options.q ? `%${escapeLike(options.q)}%` : "";
  const params = options.q ? [pattern, pattern] : [];
  const total = (db.prepare(`SELECT COUNT(*) AS count FROM members m ${where}`).get(...params) as { count: number }).count;
  const rows = db
    .prepare(
      `SELECT m.student_id, m.name, m.created_at,
         COALESCE((SELECT ROUND(SUM(r.distance_km), 2) FROM runs r WHERE r.student_id = m.student_id AND r.status = 'published'), 0) AS total_km,
         (SELECT COUNT(*) FROM runs r WHERE r.student_id = m.student_id AND r.status = 'published') AS run_count,
         (SELECT COUNT(*) FROM checkins c WHERE c.student_id = m.student_id) AS checkin_count,
         (SELECT COUNT(*) FROM posts p WHERE p.student_id = m.student_id AND p.status = 'published') AS post_count,
         (SELECT COUNT(*) FROM comments c WHERE c.student_id = m.student_id AND c.status = 'published') AS comment_count
       FROM members m
       ${where}
       ORDER BY total_km DESC, m.student_id ASC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, options.pageSize, (options.page - 1) * options.pageSize) as AdminMemberRow[];
  return {
    items: rows.map((row) => ({
      studentId: row.student_id,
      name: row.name,
      totalKm: row.total_km,
      runCount: row.run_count,
      checkinCount: row.checkin_count,
      postCount: row.post_count,
      commentCount: row.comment_count,
      createdAt: normalizeTimestamp(row.created_at),
    })),
    total,
    page: options.page,
    pageSize: options.pageSize,
  };
}
