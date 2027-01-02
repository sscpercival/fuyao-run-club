import type Database from "better-sqlite3";
import { z } from "zod";
import { ensureMember, MemberConflictError } from "../members/index.js";
import { shanghaiDateString } from "../time/index.js";
import { uploadedPhotoUrlSchema } from "../uploads/index.js";

export const checkinSchema = z.object({
  studentId: z.string().trim().min(4).max(20),
  name: z.string().trim().min(1).max(30),
  photoUrl: uploadedPhotoUrlSchema,
  activityId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  note: z.string().trim().max(300).optional(),
});

export type CheckinInput = z.infer<typeof checkinSchema>;

export interface CheckinResult {
  id: number;
  studentId: string;
  name: string;
  activityId: number | null;
  photoUrl: string;
  note: string;
  checkinDate: string;
  createdAt: string;
}

export class CheckinError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && code.startsWith("SQLITE_CONSTRAINT");
}

export function createCheckin(db: Database.Database, input: CheckinInput, now = new Date()): CheckinResult {
  const insert = db.transaction((): CheckinResult => {
    try {
      ensureMember(db, input);
    } catch (error) {
      if (error instanceof MemberConflictError) {
        throw new CheckinError(error.statusCode, error.code, error.message);
      }
      throw error;
    }

    const activityId = input.activityId ?? null;
    if (activityId !== null) {
      const activity = db.prepare("SELECT id, status FROM activities WHERE id = ?").get(activityId) as
        | { id: number; status: string }
        | undefined;
      if (!activity || activity.status === "draft" || activity.status === "cancelled") {
        throw new CheckinError(404, "NOT_FOUND", "关联的活动不存在");
      }
    }

    const checkinDate = shanghaiDateString(now);
    const existing = db
      .prepare("SELECT id FROM checkins WHERE student_id = ? AND checkin_date = ?")
      .get(input.studentId, checkinDate) as { id: number } | undefined;
    if (existing) {
      throw new CheckinError(409, "ALREADY_CHECKED_IN", "今日已打卡，明天再来");
    }

    const note = input.note ?? "";
    const createdAt = now.toISOString();
    const result = db
      .prepare(
        `INSERT INTO checkins (student_id, activity_id, photo_url, note, checkin_date, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(input.studentId, activityId, input.photoUrl, note, checkinDate, createdAt);

    return {
      id: Number(result.lastInsertRowid),
      studentId: input.studentId,
      name: input.name,
      activityId,
      photoUrl: input.photoUrl,
      note,
      checkinDate,
      createdAt,
    };
  });

  try {
    return insert.immediate();
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new CheckinError(409, "ALREADY_CHECKED_IN", "今日已打卡，明天再来");
    }
    throw error;
  }
}
