import type Database from "better-sqlite3";
import { z } from "zod";
import { ensureMember, MemberConflictError } from "../members/index.js";
import { isValidDateString, shanghaiDateString } from "../time/index.js";
import { uploadedPhotoUrlSchema } from "../uploads/index.js";

const MAX_RUN_SECONDS = 7 * 24 * 3600;

export const runSchema = z.object({
  studentId: z.string().trim().min(4).max(20),
  name: z.string().trim().min(1).max(30),
  distanceKm: z.number().finite().positive("距离必须大于 0").max(200, "单次距离不能超过 200 公里"),
  durationSec: z.number().int("用时必须为整数秒").positive("用时必须大于 0").max(MAX_RUN_SECONDS, "用时超出合理范围"),
  runDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD"),
  photoUrl: uploadedPhotoUrlSchema,
  activityId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  cadenceSpm: z.number().int("步频必须为整数").min(0).max(400, "步频超出合理范围").nullable().optional(),
  heartRateBpm: z.number().int("心率必须为整数").min(0).max(300, "心率超出合理范围").nullable().optional(),
  caloriesKcal: z.number().finite().min(0).max(20_000, "卡路里超出合理范围").nullable().optional(),
  note: z.string().trim().max(500).optional(),
});

export type RunInput = z.infer<typeof runSchema>;

export interface RunResult {
  id: number;
  studentId: string;
  name: string;
  activityId: number | null;
  distanceKm: number;
  durationSec: number;
  paceSecPerKm: number;
  runDate: string;
  photoUrl: string;
  cadenceSpm: number | null;
  heartRateBpm: number | null;
  caloriesKcal: number | null;
  note: string;
  status: "published";
  verifyState: "unverified";
  createdAt: string;
}

export class RunError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function calculatePaceSecPerKm(distanceKm: number, durationSec: number): number {
  return Math.round((durationSec / distanceKm) * 10) / 10;
}

export function createRun(db: Database.Database, input: RunInput, now = new Date()): RunResult {
  const insert = db.transaction((): RunResult => {
    if (!isValidDateString(input.runDate)) {
      throw new RunError(400, "VALIDATION_ERROR", "跑步日期不是有效日期");
    }
    if (input.runDate > shanghaiDateString(now)) {
      throw new RunError(400, "VALIDATION_ERROR", "跑步日期不能晚于今天");
    }

    try {
      ensureMember(db, input);
    } catch (error) {
      if (error instanceof MemberConflictError) {
        throw new RunError(error.statusCode, error.code, error.message);
      }
      throw error;
    }

    const activityId = input.activityId ?? null;
    if (activityId !== null) {
      const activity = db.prepare("SELECT id, status FROM activities WHERE id = ?").get(activityId) as
        | { id: number; status: string }
        | undefined;
      if (!activity || activity.status === "draft" || activity.status === "cancelled") {
        throw new RunError(404, "NOT_FOUND", "关联的活动不存在");
      }
    }

    const note = input.note ?? "";
    const createdAt = now.toISOString();
    const cadenceSpm = input.cadenceSpm ?? null;
    const heartRateBpm = input.heartRateBpm ?? null;
    const caloriesKcal = input.caloriesKcal ?? null;

    // 提交即发布：不做前置审核，立即计入 v_leaderboard，由管理员事后核验/下线。
    const result = db
      .prepare(
        `INSERT INTO runs
          (student_id, activity_id, distance_km, duration_sec, run_date, photo_url,
           cadence_spm, heart_rate_bpm, calories_kcal, note, status, verify_state, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 'unverified', ?)`,
      )
      .run(
        input.studentId,
        activityId,
        input.distanceKm,
        input.durationSec,
        input.runDate,
        input.photoUrl,
        cadenceSpm,
        heartRateBpm,
        caloriesKcal,
        note,
        createdAt,
      );

    return {
      id: Number(result.lastInsertRowid),
      studentId: input.studentId,
      name: input.name,
      activityId,
      distanceKm: input.distanceKm,
      durationSec: input.durationSec,
      paceSecPerKm: calculatePaceSecPerKm(input.distanceKm, input.durationSec),
      runDate: input.runDate,
      photoUrl: input.photoUrl,
      cadenceSpm,
      heartRateBpm,
      caloriesKcal,
      note,
      status: "published",
      verifyState: "unverified",
      createdAt,
    };
  });

  return insert.immediate();
}
