import type Database from "better-sqlite3";
import { effectiveActivityStatus, type ActivityStatus, type PublicActivityStatus } from "../activities/index.js";

export interface MemberProfileSummary {
  studentId: string;
  name: string;
  totalKm: number;
  runCount: number;
  checkinCount: number;
  bestPaceSecPerKm: number | null;
}

export interface MemberProfileRun {
  id: number;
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
  status: "published" | "removed";
  verifyState: "unverified" | "verified" | "flagged";
  createdAt: string;
}

export interface MemberProfileCheckin {
  id: number;
  activityId: number | null;
  activityTitle: string | null;
  photoUrl: string;
  note: string;
  checkinDate: string;
  createdAt: string;
}

export interface MemberRegisteredActivity {
  id: number;
  title: string;
  startAt: string;
  endAt: string;
  location: string;
  status: PublicActivityStatus;
  paceGroup: string | null;
  registeredAt: string;
}

export interface MemberProfile extends MemberProfileSummary {
  registeredActivities: MemberRegisteredActivity[];
  runs: MemberProfileRun[];
  checkins: MemberProfileCheckin[];
}

function normalizeTimestamp(value: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return `${value.replace(" ", "T")}.000Z`;
  }
  return value;
}

interface SummaryRow {
  student_id: string;
  name: string;
  total_km: number | null;
  run_count: number;
  best_pace_sec_per_km: number | null;
  checkin_count: number;
}

interface RunRow {
  id: number;
  activity_id: number | null;
  distance_km: number;
  duration_sec: number;
  run_date: string;
  photo_url: string;
  cadence_spm: number | null;
  heart_rate_bpm: number | null;
  calories_kcal: number | null;
  note: string;
  status: "published" | "removed";
  verify_state: "unverified" | "verified" | "flagged";
  created_at: string;
}

interface CheckinRow {
  id: number;
  activity_id: number | null;
  activity_title: string | null;
  photo_url: string;
  note: string;
  checkin_date: string;
  created_at: string;
}

interface RegistrationRow {
  id: number;
  title: string;
  start_at: string;
  end_at: string;
  location: string;
  status: ActivityStatus;
  pace_group: string | null;
  registered_at: string;
}

/** 按学号读取个人档案；学号不存在返回 null，不返回任何其他成员信息。 */
export function getMemberProfile(db: Database.Database, studentId: string, now = new Date()): MemberProfile | null {
  const summary = db
    .prepare(
      `SELECT
         m.student_id,
         m.name,
         (SELECT ROUND(SUM(r.distance_km), 2) FROM runs r WHERE r.student_id = m.student_id AND r.status = 'published') AS total_km,
         (SELECT COUNT(*) FROM runs r WHERE r.student_id = m.student_id AND r.status = 'published') AS run_count,
         (SELECT ROUND(MIN(CAST(r.duration_sec AS REAL) / r.distance_km), 1) FROM runs r WHERE r.student_id = m.student_id AND r.status = 'published') AS best_pace_sec_per_km,
         (SELECT COUNT(*) FROM checkins c WHERE c.student_id = m.student_id) AS checkin_count
       FROM members m
       WHERE m.student_id = ?`,
    )
    .get(studentId) as SummaryRow | undefined;
  if (!summary) return null;

  const runRows = db
    .prepare(
      `SELECT id, activity_id, distance_km, duration_sec, run_date, photo_url,
              cadence_spm, heart_rate_bpm, calories_kcal, note, status, verify_state, created_at
       FROM runs
       WHERE student_id = ?
       ORDER BY run_date DESC, created_at DESC, id DESC`,
    )
    .all(studentId) as RunRow[];

  const checkinRows = db
    .prepare(
      `SELECT c.id, c.activity_id, a.title AS activity_title, c.photo_url, c.note, c.checkin_date, c.created_at
       FROM checkins c
       LEFT JOIN activities a ON a.id = c.activity_id
       WHERE c.student_id = ?
       ORDER BY c.checkin_date DESC, c.id DESC`,
    )
    .all(studentId) as CheckinRow[];

  const registrationRows = db
    .prepare(
      `SELECT a.id, a.title, a.start_at, a.end_at, a.location, a.status, r.pace_group, r.created_at AS registered_at
       FROM registrations r
       JOIN activities a ON a.id = r.activity_id
       WHERE r.student_id = ? AND r.status = 'registered' AND a.status NOT IN ('draft', 'cancelled')
       ORDER BY a.start_at DESC, a.id DESC`,
    )
    .all(studentId) as RegistrationRow[];

  return {
    studentId: summary.student_id,
    name: summary.name,
    totalKm: summary.total_km ?? 0,
    runCount: summary.run_count,
    checkinCount: summary.checkin_count,
    bestPaceSecPerKm: summary.best_pace_sec_per_km,
    registeredActivities: registrationRows.map((row) => ({
      id: row.id,
      title: row.title,
      startAt: normalizeTimestamp(row.start_at),
      endAt: normalizeTimestamp(row.end_at),
      location: row.location,
      status: effectiveActivityStatus(row, now) as PublicActivityStatus,
      paceGroup: row.pace_group,
      registeredAt: normalizeTimestamp(row.registered_at),
    })),
    runs: runRows.map((row) => ({
      id: row.id,
      activityId: row.activity_id,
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
      createdAt: normalizeTimestamp(row.created_at),
    })),
    checkins: checkinRows.map((row) => ({
      id: row.id,
      activityId: row.activity_id,
      activityTitle: row.activity_title,
      photoUrl: row.photo_url,
      note: row.note,
      checkinDate: row.checkin_date,
      createdAt: normalizeTimestamp(row.created_at),
    })),
  };
}
